terraform {
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.0"
    }
  }
}

provider "aws" {
  profile = "arnavbharti"
  region  = "ap-south-1"
}

resource "aws_key_pair" "emr_key" {
  key_name   = "mykeypair"
  public_key = file("mykeypair.pub")
}

resource "aws_iam_role" "emr_service_role" {
  name = "EMR_DefaultRole"

  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Action = "sts:AssumeRole"
        Effect = "Allow"
        Principal = {
          Service = "elasticmapreduce.amazonaws.com"
        }
      }
    ]
  })
}

resource "aws_iam_role_policy_attachment" "emr_service_role_policy" {
  role       = aws_iam_role.emr_service_role.name
  policy_arn = "arn:aws:iam::aws:policy/service-role/AmazonElasticMapReduceRole"
}

resource "aws_iam_role" "emr_instance_profile_role" {
  name = "EMR_EC2_DefaultRole"

  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Action = "sts:AssumeRole"
        Effect = "Allow"
        Principal = {
          Service = "ec2.amazonaws.com"
        }
      }
    ]
  })
}

resource "aws_iam_role_policy_attachment" "emr_instance_profile_policy" {
  role       = aws_iam_role.emr_instance_profile_role.name
  policy_arn = "arn:aws:iam::aws:policy/service-role/AmazonElasticMapReduceforEC2Role"
}

resource "aws_iam_instance_profile" "emr_instance_profile" {
  name = "EMR_EC2_DefaultRole"
  role = aws_iam_role.emr_instance_profile_role.name
}

resource "aws_s3_bucket" "dataset_bucket" {
  bucket = "2022b1a71585p"
}

resource "aws_s3_bucket_versioning" "dataset_bucket_versioning" {
  bucket = aws_s3_bucket.dataset_bucket.id
  versioning_configuration {
    status = "Enabled"
  }
}

resource "aws_default_vpc" "default" {}

data "aws_subnets" "default_vpc_subnets" {
  filter {
    name   = "vpc-id"
    values = [aws_default_vpc.default.id]
  }
}

resource "aws_security_group" "emr_master" {
  name_prefix = "emr-master-sg"
  vpc_id      = aws_default_vpc.default.id

  ingress {
    from_port   = 22
    to_port     = 22
    protocol    = "tcp"
    cidr_blocks = ["0.0.0.0/0"]
  }

  egress {
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }
}

resource "aws_security_group" "emr_slave" {
  name_prefix = "emr-slave-sg"
  vpc_id      = aws_default_vpc.default.id

  ingress {
    from_port       = 0
    to_port         = 0
    protocol        = "-1"
    security_groups = [aws_security_group.emr_master.id]
  }

  egress {
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }
}

resource "aws_emr_cluster" "movie_analysis_cluster" {
  name          = "movie-analysis-cluster"
  release_label = "emr-7.2.0"
  applications  = ["Spark", "Hadoop", "Flink"]
  service_role  = aws_iam_role.emr_service_role.arn

  master_instance_group {
    instance_type  = "m5.xlarge"
    instance_count = 1
  }

  core_instance_group {
    instance_type  = "m5.xlarge"
    instance_count = 1
  }

  ec2_attributes {
    instance_profile                  = aws_iam_instance_profile.emr_instance_profile.name
    key_name                          = aws_key_pair.emr_key.key_name
    subnet_id                         = tolist(data.aws_subnets.default_vpc_subnets.ids)[0]
    emr_managed_master_security_group = aws_security_group.emr_master.id
    emr_managed_slave_security_group  = aws_security_group.emr_slave.id
  }

  tags = {
    Purpose = "Cloud Computing"
    Lab     = "2"
    Owner   = "2022B1A71585P"
  }
}

resource "aws_emr_instance_group" "task" {
  cluster_id     = aws_emr_cluster.movie_analysis_cluster.id
  instance_type  = "m5.xlarge"
  instance_count = 1
}

output "master_public_dns" {
  value = aws_emr_cluster.movie_analysis_cluster.master_public_dns
}

output "cluster_id" {
  value = aws_emr_cluster.movie_analysis_cluster.id
}

output "s3_bucket" {
  value = aws_s3_bucket.dataset_bucket.bucket
}

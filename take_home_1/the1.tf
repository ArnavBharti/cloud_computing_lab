terraform {
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.0"
    }
  }
}

variable "aws_region" {
  type    = string
  default = "ap-south-1"
}

variable "bits_id_last_digit" {
  type    = string
  default = "5"
}

variable "bits_id" {
  type    = string
  default = "2022B1A71585P"
}

variable "ami" {
  type    = string
  default = "ami-0c4a668b99e68bbde"
}

variable "instance_type" {
  type    = string
  default = "t3.micro"
}

variable "db_password" {
  type    = string
  default = "9IhV48yJ:4T_"
}

data "aws_availability_zones" "az" {
  state = "available"
}

provider "aws" {
  profile = "arnavbharti"
  region  = var.aws_region
}

resource "aws_vpc" "main" {
  cidr_block         = "10.${var.bits_id_last_digit}.0.0/16"
  enable_dns_support = true
}

resource "aws_subnet" "public" {
  vpc_id                  = aws_vpc.main.id
  cidr_block              = "10.${var.bits_id_last_digit}.1.0/24"
  availability_zone       = data.aws_availability_zones.az.names[0]
  map_public_ip_on_launch = true
}

resource "aws_subnet" "private" {
  vpc_id            = aws_vpc.main.id
  cidr_block        = "10.${var.bits_id_last_digit}.2.0/24"
  availability_zone = data.aws_availability_zones.az.names[1]
}

resource "aws_internet_gateway" "main" {
  vpc_id = aws_vpc.main.id
}

resource "aws_route_table" "main" {
  vpc_id = aws_vpc.main.id
  route {
    cidr_block = "0.0.0.0/0"
    gateway_id = aws_internet_gateway.main.id
  }
}

resource "aws_route_table_association" "public" {
  subnet_id      = aws_subnet.public.id
  route_table_id = aws_route_table.main.id
}

resource "aws_security_group" "sg_web" {
  name   = "sg_web"
  vpc_id = aws_vpc.main.id

  ingress {
    from_port   = 80
    to_port     = 80
    protocol    = "tcp"
    cidr_blocks = ["0.0.0.0/0"]
  }
}

resource "aws_security_group" "sg_db" {
  name   = "sg_db"
  vpc_id = aws_vpc.main.id

  ingress {
    from_port       = 3306
    to_port         = 3306
    protocol        = "tcp"
    security_groups = [aws_security_group.sg_web.id]
  }
}

resource "aws_instance" "web" {
  ami                    = var.ami
  instance_type          = var.instance_type
  subnet_id              = aws_subnet.public.id
  vpc_security_group_ids = [aws_security_group.sg_web.id]

  user_data = <<-EOF
              #!/bin/bash
              yum update -y
              amazon-linux-extras install -y nginx1
              systemctl start nginx
              systemctl enable nginx
              echo "<p>BITS ID: ${var.bits_id}</p><p>DB Private IP: ${aws_instance.db.private_ip}</p>" > /usr/share/nginx/html/index.html
              EOF
}

resource "aws_instance" "db" {
  ami                    = var.ami
  instance_type          = var.instance_type
  subnet_id              = aws_subnet.private.id
  vpc_security_group_ids = [aws_security_group.db_sg.id]

  user_data = <<-EOF
              #!/bin/bash
              yum update -y
              yum install -y mysql-server
              systemctl start mysqld
              systemctl enable mysqld
              mysql -e "ALTER USER 'root'@'localhost' IDENTIFIED BY '${var.db_password}';"
              EOF
}

output "web_public_ip" {
  value = aws_instance.web.public_ip
}

output "db_private_ip" {
  value = aws_instance.db.private_ip
}

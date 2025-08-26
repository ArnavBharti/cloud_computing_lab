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
  region  = var.aws_region
}

variable "aws_region" {
  type        = string
  default     = "ap-south-1"
  description = "The region used for AWS services."
}

variable "bits_id_last_digit" {
  type        = string
  default     = "5"
  description = "Second octet of CIDR block."
}

variable "bits_id" {
  type        = string
  default     = "2022B1A71585P"
  description = "BITS ID that has to be displayed on homepage."
}

variable "ami" {
  type        = string
  default     = "ami-02d26659fd82cf299"
  description = "Ubuntu Server 24.04 LTS (HVM)"
}

variable "instance_type" {
  type    = string
  default = "t3.micro"
}

variable "db_password" {
  type        = string
  default     = "9IhV48yJ:4T_"
  sensitive   = true
  description = "Root password of MySQL."
}

data "aws_availability_zones" "az" {
  state = "available"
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

resource "aws_eip" "nat" {}

resource "aws_nat_gateway" "main" {
  allocation_id = aws_eip.nat.id
  subnet_id     = aws_subnet.public.id
  depends_on    = [aws_internet_gateway.main]
}

resource "aws_route_table" "public" {
  vpc_id = aws_vpc.main.id
  route {
    cidr_block = "0.0.0.0/0"
    gateway_id = aws_internet_gateway.main.id
  }
}

resource "aws_route_table_association" "public" {
  subnet_id      = aws_subnet.public.id
  route_table_id = aws_route_table.public.id
}

resource "aws_route_table" "private" {
  vpc_id = aws_vpc.main.id
  route {
    cidr_block     = "0.0.0.0/0"
    nat_gateway_id = aws_nat_gateway.main.id
  }
}

resource "aws_route_table_association" "private" {
  subnet_id      = aws_subnet.private.id
  route_table_id = aws_route_table.private.id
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

  egress {
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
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

  egress {
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }
}

resource "aws_instance" "web" {
  ami                    = var.ami
  instance_type          = var.instance_type
  subnet_id              = aws_subnet.public.id
  vpc_security_group_ids = [aws_security_group.sg_web.id]

  user_data = <<-EOF
              #!/bin/bash
              echo 'Acquire::ForceIPv4 "true";' > /etc/apt/apt.conf.d/99force-ipv4
              apt-get update -y
              apt-get install -y nginx
              systemctl start nginx
              systemctl enable nginx
              echo "<p>BITS ID: ${var.bits_id}</p><p>DB Private IP: ${aws_instance.db.private_ip}</p>" > /var/www/html/index.html
              EOF

  depends_on = [aws_instance.db]
}

resource "aws_instance" "db" {
  ami                    = var.ami
  instance_type          = var.instance_type
  subnet_id              = aws_subnet.private.id
  vpc_security_group_ids = [aws_security_group.sg_db.id]

  user_data = <<-EOF
              #!/bin/bash
              echo 'Acquire::ForceIPv4 "true";' > /etc/apt/apt.conf.d/99force-ipv4
              export DEBIAN_FRONTEND=noninteractive
              apt-get update -y
              apt-get install -y mysql-server
              systemctl start mysqld
              systemctl enable mysqld
              mysql -e "ALTER USER 'root'@'localhost' IDENTIFIED WITH mysql_native_password BY '${var.db_password}';"
              EOF
}

output "web_public_ip" {
  value = aws_instance.web.public_ip
}

output "db_private_ip" {
  value = aws_instance.db.private_ip
}

data "aws_ssm_parameter" "al2023" {
  name = "/aws/service/ami-amazon-linux-latest/al2023-ami-kernel-default-x86_64"
}

resource "aws_security_group" "jenkins" {
  name   = "mobyra-jenkins"
  vpc_id = aws_vpc.main.id

  ingress {
    description = "Interface Jenkins et webhooks GitHub"
    from_port   = 8080
    to_port     = 8080
    protocol    = "tcp"
    cidr_blocks = concat([var.admin_cidr], var.github_hook_cidrs)
  }

  ingress {
    description = "SSH administrateur"
    from_port   = 22
    to_port     = 22
    protocol    = "tcp"
    cidr_blocks = [var.admin_cidr]
  }

  egress {
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }
}

resource "aws_instance" "jenkins" {
  ami                    = data.aws_ssm_parameter.al2023.value
  instance_type          = "t3.small"
  subnet_id              = aws_subnet.public[0].id
  vpc_security_group_ids = [aws_security_group.jenkins.id]
  iam_instance_profile   = "LabInstanceProfile"
  key_name               = var.key_name
  user_data = templatefile("${path.module}/jenkins-init.sh.tpl", {
    dockerfile = file("${path.module}/../../jenkins/Dockerfile")
  })

  root_block_device {
    volume_size = 30
    volume_type = "gp3"
  }

  # Accès au profil LabRole depuis le conteneur Jenkins
  metadata_options {
    http_tokens                 = "required"
    http_put_response_hop_limit = 2
  }

  lifecycle {
    ignore_changes = [ami]
  }

  depends_on = [aws_route_table_association.public]

  tags = { Name = "mobyra-jenkins" }
}

resource "aws_eip" "jenkins" {
  instance = aws_instance.jenkins.id
  domain   = "vpc"
}

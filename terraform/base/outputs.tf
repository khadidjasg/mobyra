output "jenkins_url" {
  value = "http://${aws_eip.jenkins.public_ip}:8080"
}

output "jenkins_ip" {
  value = aws_eip.jenkins.public_ip
}

output "reports_bucket" {
  value = local.reports_bucket_name
}
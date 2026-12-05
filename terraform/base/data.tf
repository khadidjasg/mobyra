resource "aws_ecr_repository" "app" {
  for_each     = toset(["mobyra-api", "mobyra-web"])
  name         = each.key
  force_delete = true

  image_scanning_configuration {
    scan_on_push = true
  }
}

resource "aws_dynamodb_table" "sales_events" {
  name         = "mobyra-sales-events"
  billing_mode = "PAY_PER_REQUEST"
  hash_key     = "id"

  attribute {
    name = "id"
    type = "S"
  }
}

resource "aws_dynamodb_table" "incidents" {
  name         = "mobyra-incidents"
  billing_mode = "PAY_PER_REQUEST"
  hash_key     = "id"

  attribute {
    name = "id"
    type = "S"
  }
}

resource "aws_s3_bucket" "reports" {
  bucket        = "mobyra-reports-${data.aws_caller_identity.current.account_id}"
  force_destroy = true
}

resource "aws_s3_bucket_public_access_block" "reports" {
  bucket                  = aws_s3_bucket.reports.id
  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

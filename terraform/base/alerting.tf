data "archive_file" "incident" {
  type        = "zip"
  source_file = "${path.module}/../../lambda/incident.py"
  output_path = "${path.module}/incident.zip"
}

resource "aws_sns_topic" "alerts" {
  name = "mobyra-alerts"
}

resource "aws_lambda_function" "incident" {
  function_name    = "mobyra-incident"
  role             = data.aws_iam_role.lab_role.arn
  runtime          = "python3.12"
  handler          = "incident.handler"
  filename         = data.archive_file.incident.output_path
  source_code_hash = data.archive_file.incident.output_base64sha256
  timeout          = 15

  environment {
    variables = {
      INCIDENTS_TABLE = aws_dynamodb_table.incidents.name
      REPORTS_BUCKET  = aws_s3_bucket.reports.bucket
    }
  }
}

resource "aws_lambda_permission" "sns" {
  statement_id  = "AllowSNS"
  action        = "lambda:InvokeFunction"
  function_name = aws_lambda_function.incident.function_name
  principal     = "sns.amazonaws.com"
  source_arn    = aws_sns_topic.alerts.arn
}

resource "aws_sns_topic_subscription" "incident" {
  topic_arn = aws_sns_topic.alerts.arn
  protocol  = "lambda"
  endpoint  = aws_lambda_function.incident.arn
}

#!/usr/bin/env bash
# Vérifie LabRole, crée l'état distant Terraform et une alerte de budget
source "$(dirname "$0")/common.sh"

aws iam get-role --role-name LabRole --query Role.Arn --output text

aws s3api head-bucket --bucket "$STATE_BUCKET" 2>/dev/null || aws s3 mb "s3://$STATE_BUCKET"
aws s3api put-bucket-versioning --bucket "$STATE_BUCKET" --versioning-configuration Status=Enabled

# Bucket des rapports (créé ici : le Lab refuse la lecture de sa configuration par Terraform)
REPORTS_BUCKET="mobyra-reports-$ACCOUNT"
aws s3api head-bucket --bucket "$REPORTS_BUCKET" 2>/dev/null || aws s3 mb "s3://$REPORTS_BUCKET"

aws dynamodb describe-table --table-name "$LOCK_TABLE" >/dev/null 2>&1 || {
  aws dynamodb create-table --table-name "$LOCK_TABLE" \
    --attribute-definitions AttributeName=LockID,AttributeType=S \
    --key-schema AttributeName=LockID,KeyType=HASH \
    --billing-mode PAY_PER_REQUEST >/dev/null
  aws dynamodb wait table-exists --table-name "$LOCK_TABLE"
}

if [ -n "${BUDGET_EMAIL:-}" ]; then
  aws budgets create-budget --account-id "$ACCOUNT" \
    --budget '{"BudgetName":"mobyra","BudgetLimit":{"Amount":"10","Unit":"USD"},"TimeUnit":"MONTHLY","BudgetType":"COST"}' \
    --notifications-with-subscribers "[{\"Notification\":{\"NotificationType\":\"ACTUAL\",\"ComparisonOperator\":\"GREATER_THAN\",\"Threshold\":80},\"Subscribers\":[{\"SubscriptionType\":\"EMAIL\",\"Address\":\"$BUDGET_EMAIL\"}]}]" \
    || echo "Budget non créé (droits du Lab ou budget existant)"
fi
"""Enregistre les alarmes CloudWatch reçues par SNS dans DynamoDB et S3."""
import json
import os
import uuid
from datetime import datetime, timezone

import boto3


def handler(event, context):
    table = boto3.resource("dynamodb").Table(os.environ["INCIDENTS_TABLE"])
    s3 = boto3.client("s3")
    ids = []
    for record in event.get("Records", []):
        message = record["Sns"]["Message"]
        try:
            alarm = json.loads(message)
        except json.JSONDecodeError:
            alarm = {"AlarmName": "manuel", "NewStateReason": message}
        now = datetime.now(timezone.utc)
        incident = {
            "id": str(uuid.uuid4()),
            "alarm": alarm.get("AlarmName", "inconnue"),
            "state": alarm.get("NewStateValue", "ALARM"),
            "reason": alarm.get("NewStateReason", ""),
            "created_at": now.isoformat(),
        }
        table.put_item(Item=incident)
        s3.put_object(
            Bucket=os.environ["REPORTS_BUCKET"],
            Key=f"incidents/{now:%Y/%m/%d}/{incident['id']}.json",
            Body=json.dumps({**incident, "detail": alarm}, ensure_ascii=False),
            ContentType="application/json",
        )
        ids.append(incident["id"])
    return {"incidents": ids}

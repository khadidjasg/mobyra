"""Journal des ventes dans DynamoDB (activé par la variable SALES_TABLE)."""
import logging
import uuid
from datetime import datetime, timezone
from decimal import Decimal

from .config import AWS_REGION, SALES_TABLE

logger = logging.getLogger("mobyra.events")


def record_sale_event(event: str, sale: dict) -> None:
    """Enregistre un événement de vente. Une panne du journal ne bloque pas la vente."""
    if not SALES_TABLE:
        return
    try:
        import boto3
        from botocore.config import Config

        table = boto3.resource(
            "dynamodb",
            region_name=AWS_REGION,
            config=Config(connect_timeout=2, read_timeout=2, retries={"max_attempts": 2}),
        ).Table(SALES_TABLE)
        table.put_item(
            Item={
                "id": str(uuid.uuid4()),
                "event": event,
                "sale_number": sale["number"],
                "total": Decimal(str(sale["total"])),
                "items_count": sale["items_count"],
                "created_at": datetime.now(timezone.utc).isoformat(),
            }
        )
    except Exception:
        logger.exception("Journalisation DynamoDB impossible")

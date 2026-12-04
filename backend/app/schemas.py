"""Modèles de validation (Pydantic v2)."""
from typing import List, Literal, Optional

from pydantic import BaseModel, Field, field_validator, model_validator


class Stripped(BaseModel):
    @field_validator("*", mode="before")
    @classmethod
    def strip_strings(cls, v):
        return v.strip() if isinstance(v, str) else v


class Variant(Stripped):
    color: str = Field(min_length=1, max_length=40)
    colorHex: str = Field(default="#cccccc", pattern=r"^#[0-9a-fA-F]{6}$")
    storage: str = Field(min_length=1, max_length=20)
    stock: int = Field(default=0, ge=0, le=100000)


class ProductIn(Stripped):
    name: str = Field(min_length=2, max_length=100)
    brand: str = Field(min_length=1, max_length=50)
    description: str = Field(min_length=10, max_length=2000)
    price: float = Field(gt=0)
    cost: float = Field(default=0, ge=0)
    rating: float = Field(default=4.0, ge=0, le=5)
    image_url: str = Field(default="", max_length=500)
    variants: List[Variant] = Field(min_length=1, max_length=40)

    @model_validator(mode="after")
    def unique_variants(self):
        seen = set()
        for v in self.variants:
            key = (v.color.lower(), v.storage.lower())
            if key in seen:
                raise ValueError(f"Variante en double : {v.color} / {v.storage}")
            seen.add(key)
        return self


class StockAdjust(Stripped):
    color: str = Field(min_length=1)
    storage: str = Field(min_length=1)
    quantity: int = Field(gt=0, le=100000)
    operation: Literal["restock", "remove"] = "restock"


class SaleItemIn(Stripped):
    product_id: str
    color: str = Field(min_length=1)
    storage: str = Field(min_length=1)
    quantity: int = Field(ge=1, le=100)
    unit_price: Optional[float] = Field(default=None, gt=0)


class SaleIn(Stripped):
    items: List[SaleItemIn] = Field(min_length=1, max_length=20)
    customer_name: str = Field(default="", max_length=80)
    payment_method: Literal["cash", "card", "transfer"] = "cash"
    note: str = Field(default="", max_length=200)


class LoginIn(BaseModel):
    username: str = Field(min_length=1, max_length=60)
    password: str = Field(min_length=1, max_length=200)

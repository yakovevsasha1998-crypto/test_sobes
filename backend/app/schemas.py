from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field

Positive = Annotated[int, Field(gt=0, le=1_000_000)]
Kind = Literal["purchase", "sale", "withdrawal", "transfer_in", "transfer_out"]


class Input(BaseModel):
    model_config = ConfigDict(strict=True, extra="forbid")


class Trade(Input):
    product_id: Positive
    quantity: Positive


class Rule(Input):
    enabled: bool
    threshold: int = Field(ge=0, le=100)
    batch: int = Field(ge=1, le=100)


class Withdrawal(Input):
    amount: Positive


class Simulation(Input):
    days: int = Field(ge=1, le=100)

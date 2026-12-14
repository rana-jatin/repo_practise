from .cart import Cart
from .pricing import line_tax


def render_invoice(cart: Cart) -> str:
    lines = [f"Invoice for {cart.owner}"]
    for item in cart.items:
        lines.append(
            f"{item.product.name:<20} x{item.quantity:<3} {item.line_total:>10}  tax {line_tax(item)}"
        )
    lines.append(f"{'Subtotal':<25}{cart.subtotal():>10}")
    if cart.coupon:
        lines.append(f"{'Discount (' + cart.coupon.code + ')':<25}{-cart.discount():>10}")
    lines.append(f"{'Tax':<25}{cart.tax():>10}")
    lines.append(f"{'Total':<25}{cart.total():>10}")
    return "\n".join(lines)

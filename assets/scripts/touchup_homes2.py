"""Closed joints in the animal homes, in the unscaled Blender frame."""


def shingle_heights(thickness, radius, under_ridge):
    """Keep the upright part of each butt below the next board's top.

    Only the chamfer should show above the next course. Snow sits on the
    slope and the chamfer, but leaves any exposed vertical strip bare.
    The last row meets a round ridge or a batten without a full lap.
    """
    butt = thickness - 0.004
    return butt - radius * (0.6 if under_ridge else 1.1), butt


def bands_between(bottom, top, count):
    """Butt the planks together. Their rounded edges draw the seams."""
    cuts = [bottom + (top - bottom) * i / count for i in range(count + 1)]
    return list(zip(cuts, cuts[1:]))

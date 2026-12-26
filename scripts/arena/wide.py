"""Draws the land round one of the twelve bigger places: python wide.py heath near 8192 14, then the same with far.
Six are 1.5 times as big as the first ones and six twice as big, and so are the painter's height and the open ground in the middle."""

from wide_base import *
from wide_double import DRAW as double
from wide_half import DRAW as half

{**half, **double}[NAME]()
paint(NAME, W, SP, which, hold, eye=1.6 * BIG)

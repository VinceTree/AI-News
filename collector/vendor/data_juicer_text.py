# Apache-2.0, selected standalone routines from https://github.com/datajuicer/data-juicer/blob/a37c2b324ff3ddb1912c38c02a1c5074098a7447/data_juicer/ops/deduplicator/document_minhash_deduplicator.py
# Modified to isolate the token windows and repetition metrics from the original pipeline.
# Some code here has been modified from:
# https://github.com/bigcode-project/bigcode-dataset/blob/main/near_deduplication/minhash_deduplication.py
# --------------------------------------------------------
from itertools import islice

_WORD_SHINGLE_BLOCK_TOKENS = 1 << 13


def _shingle_starts(units, window_size):
    """Use one partial window only when no full window fits the document."""
    if len(units) < window_size:
        return range(1) if any(units) else range(0)
    return range(len(units) - window_size + 1)


def _iter_word_shingles(tokens, window_size):
    """Emit shingles with the original overlap between consecutive token blocks."""
    tokens = iter(tokens)
    carry = []
    block_size = max(_WORD_SHINGLE_BLOCK_TOKENS, window_size)
    while block := list(islice(tokens, block_size)):
        words = carry + block
        # A full block is at least one window wide, so only a short first block
        # can have too few words once the overlap is included.
        for start in _shingle_starts(words, window_size):
            yield str.encode(" ".join(words[start : start + window_size]))
        carry = words[-(window_size - 1) :] if window_size > 1 else []

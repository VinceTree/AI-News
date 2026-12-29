# Apache-2.0, selected standalone routines from https://github.com/huggingface/datatrove/blob/441859a817523971db38ced2612b08f80b194d76/src/datatrove/pipeline/filters/gopher_repetition_filter.py
# Modified to isolate the token windows and repetition metrics from the original pipeline.


def find_duplicates(x: list[str]) -> tuple[int, int]:
    unique_x = set()
    duplicate_chars = 0
    duplicate_elements = 0
    for element in x:
        if element in unique_x:
            duplicate_chars += len(element)
            duplicate_elements += 1

        else:
            unique_x.add(element)
    return duplicate_elements, duplicate_chars

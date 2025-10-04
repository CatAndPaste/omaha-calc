from itertools import combinations
import numpy as np
import cProfile

from lookup_tables import hash_adjust, hash_values, unique5, flushes

'''
This module is a simple Python adaptation of the well-known bitwise/hashtable method by CactusKev:
http://suffe.cool/poker/evaluator.html

TODO: Implement Cython for faster evaluation
'''


# Constants
STRAIGHT_FLUSH = 1
FOUR_OF_A_KIND = 2
FULL_HOUSE = 3
FLUSH = 4
STRAIGHT = 5
THREE_OF_A_KIND = 6
TWO_PAIR = 7
ONE_PAIR = 8
HIGH_CARD = 9

PRIMES = [2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37, 41]

def init_deck():
    deck = []
    suit = 0x8000
    for i in range(4):
        for j in range(13):
            deck.append(PRIMES[j] | (j << 8) | suit | (1 << (16 + j)))
        suit >>= 1
    return deck


def print_hand(hand):
    ranks = '23456789TJQKA'
    suit_codes = {0x8000: 'c', 0x4000: 'd', 0x2000: 'h', 0x1000: 's'}

    for card in hand:
        rank = (card >> 8) & 0xF
        suit_code = card & 0xF000
        suit = suit_codes[suit_code]
        print(f'{ranks[rank]}{suit}', end=' ')
    print()


def hand_rank(val):
    if val > 6185:
        return HIGH_CARD
    if val > 3325:
        return ONE_PAIR
    if val > 2467:
        return TWO_PAIR
    if val > 1609:
        return THREE_OF_A_KIND
    if val > 1599:
        return STRAIGHT
    if val > 322:
        return FLUSH
    if val > 166:
        return FULL_HOUSE
    if val > 10:
        return FOUR_OF_A_KIND
    return STRAIGHT_FLUSH


def find_fast(u):
    """ Masks and %= are needed to implement C-like unsigned integer behaviour """
    u = (u + 0xe91aaa35) & 0xffffffff
    u ^= (u >> 16) & 0xffffffff
    u = (u + (u << 8)) & 0xffffffff
    u ^= (u >> 4) & 0xffffffff
    b = (u >> 8) & 0x1ff
    a = ((u + (u << 2)) >> 19) & 0xffffffff
    r = a ^ hash_adjust[b]
    r %= 8192
    return r


def eval_5cards(c1, c2, c3, c4, c5):
    q = (c1 | c2 | c3 | c4 | c5) >> 16

    if c1 & c2 & c3 & c4 & c5 & 0xf000:
        return flushes[q]

    if unique5[q]:
        return unique5[q]

    q = (c1 & 0xff) * (c2 & 0xff) * (c3 & 0xff) * (c4 & 0xff) * (c5 & 0xff)
    return hash_values[find_fast(q)]


def find_winner(num_players, num_combos, hands_combos, hands_combos_, hands_combos__, comm_combos, comm_combos_, comm_combos__):
    best_hands = [9999 for _ in range(num_players)]
    for i in range(num_combos):
        for k in range(10):
            for j in range(num_players):
                hand = (hands_combos[j][i] | comm_combos[k]) >> 16
                hand_ = hands_combos_[j][i] & comm_combos_[k] & 0xf000
                if hand_:
                    h = flushes[hand]
                    if best_hands[j] > h:
                        best_hands[j] = h
                    continue
                if unique5[hand]:
                    h = unique5[hand]
                    if best_hands[j] > h:
                        best_hands[j] = h
                    continue
                hand__ = hands_combos__[j][i] * comm_combos__[k]
                h = hash_values[find_fast(hand__)]
                if best_hands[j] > h:
                    best_hands[j] = h

    res = [0 for _ in range(num_players + 1)]
    best = 9999
    for i in range(num_players):
        if best_hands[i] > best:
            continue
        if best_hands[i] < best:
            best = best_hands[i]
            res[0] = 1
            res[1] = i
        else:
            res[0] += 1
            res[res[0]] = i

    return res




def eval_5hand(hand):
    c1, c2, c3, c4, c5 = hand
    return eval_5cards(c1, c2, c3, c4, c5)


def find_best_hand(hand, board):
    best_rank = 9999

    for hand_comb in combinations(hand, 2):
        for board_comb in combinations(board, 3):
            current_hand = list(hand_comb) + list(board_comb)
            rank = eval_5cards(*current_hand)
            if rank < best_rank:
                best_rank = rank

    return best_rank


def decode_hand(hand_str):
    suits = {'c': 0x8000, 'd': 0x4000, 'h': 0x2000, 's': 0x1000}
    ranks = {'2': 0, '3': 1, '4': 2, '5': 3, '6': 4, '7': 5,
             '8': 6, '9': 7, 'T': 8, 'J': 9, 'Q': 10, 'K': 11, 'A': 12}
    primes = [2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37, 41]

    hand = []
    for i in range(0, len(hand_str), 2):
        rank = hand_str[i]
        suit = hand_str[i + 1].lower()
        card = primes[ranks[rank]] | (ranks[rank] << 8) | suits[suit] | (1 << (16 + ranks[rank]))
        hand.append(card)

    return hand


def test_hand_evaluation(num_hands=1000000):
    deck = init_deck()
    hand_types = {1: 'Straight Flush', 2: 'Four of a Kind', 3: 'Full House', 4: 'Flush',
                  5: 'Straight', 6: 'Three of a Kind', 7: 'Two Pair', 8: 'One Pair', 9: 'High Card'}

    hand_counts = {hand_type: 0 for hand_type in hand_types.values()}

    for _ in range(num_hands):
        np.random.shuffle(deck)
        hand = deck[:5]
        rank = eval_5hand(hand)
        hand_type = hand_types[hand_rank(rank)]
        hand_counts[hand_type] += 1

    print('\nHand Type Counts:')
    for hand_type, count in hand_counts.items():
        print(f'{hand_type}: {count}')


if __name__ == "__main__":
    # simulating num_hands games with randomly given cards, finding and printing the winning combos
    #
    # Precalculated values:
    # Royal Flush: 0.000154% (1 / 649,740)
    # Straight Flush: 0.00139% (1 / 72,193)
    # Four of a Kind: 0.0240% (1 / 4,165)
    # Full House: 0.1441% (1 / 694)
    # Flush: 0.197% (1 / 508)
    # Straight: 0.392% (1 / 255)
    # Three of a Kind: 2.11% (1 / 47.3)
    # Two Pair: 4.75% (1 / 21.0)
    # One Pair: 42.3% (1 / 2.37)
    # High Card: 50.1% (1 / 1.99)
    #
    cProfile.run('test_hand_evaluation()', sort='cumulative')
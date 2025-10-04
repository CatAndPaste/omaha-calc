# distutils: language = c++
# cython: language_level=3

cdef extern from "arrays.h":
    cdef unsigned short flushes[]
    cdef unsigned short unique5[]
    cdef unsigned short hash_adjust[]
    cdef unsigned short hash_values[]

cdef unsigned int find_fast(unsigned int u):
    cdef unsigned int a, b, r
    u += 0xe91aaa35
    u ^= u >> 16
    u += u << 8
    u ^= u >> 4
    b = (u >> 8) & 0x1ff
    a = (u + (u << 2)) >> 19
    r = a ^ hash_adjust[b]
    return r

def find_winner(int num_players, int num_combos, hands_combos, hands_combos_, hands_combos__, comm_combos, comm_combos_, comm_combos__):
    cdef int i, j, k
    cdef short best, h
    cdef short[10] best_hands
    cdef int[10] res
    for i in range(num_players):
        best_hands[i] = 9999
        res[i] = 9999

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
                h = unique5[hand]
                if h:
                    if best_hands[j] > h:
                        best_hands[j] = h
                    continue
                hand__ = hands_combos__[j][i] * comm_combos__[k]
                h = hash_values[find_fast(hand__)]
                if best_hands[j] > h:
                    best_hands[j] = h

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
import asyncio
import json
from itertools import chain, combinations
from typing import Dict

import numpy as np
from fastapi import FastAPI, Request, HTTPException, Response
from fastapi.templating import Jinja2Templates
from pydantic import BaseModel
from starlette.responses import StreamingResponse
from starlette.staticfiles import StaticFiles

import evaluation as eval_tool
import eval as evaluation
from auth import verify_token, get_token

SUITS = ['h', 'd', 'c', 's']
VALUES = ['2', '3', '4', '5', '6', '7', '8', '9', 'T', 'J', 'Q', 'K', 'A']
DECK = (73730, 139523, 270853, 533255, 1057803, 2106637, 4204049, 8398611, 16787479, 33564957, 67119647, 134228773, 268446761, 81922, 147715, 279045, 541447, 1065995, 2114829, 4212241, 8406803, 16795671, 33573149, 67127839, 134236965, 268454953, 98306, 164099, 295429, 557831, 1082379, 2131213, 4228625, 8423187, 16812055, 33589533, 67144223, 134253349, 268471337, 69634, 135427, 266757, 529159, 1053707, 2102541, 4199953, 8394515, 16783383, 33560861, 67115551, 134224677, 268442665)

PREFIX = "" #"/poker"

app = FastAPI()

app.mount("/static", StaticFiles(directory="static"), name="static")
templates = Jinja2Templates(directory="templates")


@app.get("/")
async def read_root(request: Request):
    token_verified = await verify_token(request)

    response = templates.TemplateResponse(
        "pokertable.html",
        {
            "page_title": "Omaha Calculator",
            "request": request,
            "url_prefix": PREFIX
         }
    )

    if not token_verified:
        response.set_cookie(key="token", value=get_token(), path="/", max_age=180 * 24 * 3600)

    return response


class HandComparisonInput(BaseModel):
    num_players: int
    players_hands: Dict
    dead_cards: str
    max_simulations: int = 2000


def prepare_game_data(hands: [[int]], remaining_deck: [int]):
    hands_combos = []
    hands_combos_ = []
    hands_combos__ = []
    for hand in hands:
        hand_combo = []
        hand_combo_ = []
        hand_combo__ = []
        for c in combinations(hand, 2):
            hand_combo.append(c[0] | c[1])
            hand_combo_.append(c[0] & c[1])
            hand_combo__.append((c[0] & 0xff) * (c[1] & 0xff))
        hands_combos.append(hand_combo)
        hands_combos_.append(hand_combo_)
        hands_combos__.append(hand_combo__)

    deck_combos = list(combinations(remaining_deck, 5))
    np.random.shuffle(deck_combos)

    return hands_combos, hands_combos_, hands_combos__, deck_combos


def monte_carlo_simulation(num_players, hands_combos, hands_combos_, hands_combos__, deck_combos, max_simulations):
    wins = [0 for _ in range(num_players)]
    ties = [0 for _ in range(num_players)]
    num_simulations = 0
    num_combos = len(hands_combos[0])

    for comm_cards in deck_combos[:max_simulations]:
        combos = list(combinations(comm_cards, 3))
        comm_combos = [c[0] | c[1] | c[2] for c in combos]
        comm_combos_ = [c[0] & c[1] & c[2] for c in combos]
        comm_combos__ = [(c[0] & 0xff) * (c[1] & 0xff) * (c[2] & 0xff) for c in combos]
        res = evaluation.find_winner(num_players, num_combos, hands_combos, hands_combos_, hands_combos__, comm_combos, comm_combos_, comm_combos__)
        if res[0] == 1:
            wins[res[1]] += 1
        else:
            for i in range(0, res[0]):
                ties[res[i + 1]] += 1
        num_simulations += 1

    wins = [(w / num_simulations) * 100 for w in wins]
    ties = [(t / num_simulations) * 100 for t in ties]

    return wins, ties


async def compare_hands_async(num_players: int, players_hands: [str], dead_cards: str, max_simulations : int) -> ([], []):
    players_hands = [eval_tool.decode_hand(hand) for hand in players_hands]
    dead_cards = eval_tool.decode_hand(dead_cards)
    remaining_deck = [card for card in DECK if card not in chain(*players_hands, dead_cards)]

    hands_combos, hands_combos_, hands_combos__, deck_combos = prepare_game_data(players_hands, remaining_deck)

    wins, ties = await asyncio.to_thread(monte_carlo_simulation, num_players,
                                         hands_combos, hands_combos_, hands_combos__, deck_combos, max_simulations)

    return wins, ties


async def compare_pairs(num_players, player_bindings, players_hands, dead_cards, max_simulations):
    players_hands = [eval_tool.decode_hand(hand) for hand in players_hands]
    dead_cards = eval_tool.decode_hand(dead_cards)
    remaining_deck = [card for card in DECK if card not in chain(*players_hands, dead_cards)]

    hands_combos, hands_combos_, hands_combos__, deck_combos = prepare_game_data(players_hands, remaining_deck)

    pair_results = []
    player_ixs = [i for i in range(num_players)]
    duos = list(combinations(player_ixs, 2))
    duos_length = len(duos)
    count = 0
    yield json.dumps({"progress": 0.1}) + '\n'

    for i, j in duos:
        wins, ties = monte_carlo_simulation(2,
                                            [hands_combos[i], hands_combos[j]],
                                            [hands_combos_[i], hands_combos_[j]],
                                            [hands_combos__[i], hands_combos__[j]],
                                            deck_combos, max_simulations)
        if wins[1] > wins[0]:
            wins[1], wins[0] = wins[0], wins[1]
            ties[1], ties[0] = ties[1], ties[0]
            i, j = j, i
        pair_results.append(((player_bindings[i], player_bindings[j]), wins[0], wins[1], ties[0], ties[1]))
        count += 1
        yield json.dumps({"progress": 0.1 + 0.9 * (count / duos_length)}) + '\n'

    sorted_results = sorted(pair_results, key=lambda x: abs(x[1] - x[2]), reverse=True)

    yield json.dumps({"results": sorted_results}) + '\n'


@app.post("/compare-pairs/")
async def compare_pairs_endpoint(request: Request, input_data: HandComparisonInput):
    await verify_token(request)

    player_bindings = []
    player_hands = []
    for p, h in input_data.players_hands.items():
        player_bindings.append(p)
        player_hands.append(h)

    generator = compare_pairs(input_data.num_players, player_bindings, player_hands, input_data.dead_cards,
                                    input_data.max_simulations)

    return StreamingResponse(generator, media_type="text/event-stream")


@app.post("/compare-hands/")
async def compare_hands_endpoint(request: Request, input_data: HandComparisonInput):
    await verify_token(request)

    player_bindings = []
    player_hands = []
    for p, h in input_data.players_hands.items():
        player_bindings.append(p)
        player_hands.append(h)

    wins, ties = await compare_hands_async(input_data.num_players, player_hands, input_data.dead_cards,
                                           input_data.max_simulations)
    return {"players": player_bindings, "wins": wins, "ties": ties}
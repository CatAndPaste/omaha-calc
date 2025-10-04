document.addEventListener('DOMContentLoaded', (event) => {
    let selectedSeat = document.querySelector('.seat[data-seat="1"]');
    let maxCardsPerHand = 7;
    let simulationMultiplier = 1;
    let controller = null;

    selectedSeat.classList.add('selected');

    function updateSeatSelection(seat) {
        if (selectedSeat) {
            selectedSeat.classList.remove('selected');
        }
        selectedSeat = seat;
        selectedSeat.classList.add('selected');
    }

    function moveCardToSeat(card, seat) {
        const emptySlot = Array.from(seat.querySelectorAll('.slot'))
            .filter(slot => slot.style.display !== 'none' && !slot.classList.contains('filled'))
            .shift();
        if (emptySlot) {
            if (seat.classList.contains('dead')) {
                toggleDeadHand(seat.dataset.seat)
            }
            emptySlot.appendChild(card);
            emptySlot.classList.add('filled');
            checkFullHands(seat.getAttribute('data-seat'));
        }
    }

    function moveCardToDeck(card) {
        const originalSlotId = card.getAttribute('data-id');
        const originalSlot = document.getElementById(originalSlotId);
        if (originalSlot) {
            originalSlot.appendChild(card);
            card.closest('.slot').classList.remove('filled');
            checkFullHands();
        }
    }

    function updateResults(players, wins, ties) {
        players.forEach((player, index) => {
            const winElement = document.querySelector(`#winpct${player}`);
            const tieElement = document.querySelector(`#tiepct${player}`);

            winElement.textContent = wins[index].toFixed(2);
            tieElement.textContent = ties[index].toFixed(2);

            const chancesElement = winElement.closest('.seat').querySelector('.chances');
            chancesElement.style.display = 'block';
            const nameElement = winElement.closest('.seat').querySelector('.seat-name');
            nameElement.style.display = 'none';

        });
    }

    function updateDuelsOutcome(players, wins, ties) {
        resetTableStats();
        updateResults(players, wins, ties);
        players.forEach(player => {
            const seat = document.querySelector(`.seat[data-seat="${player}"]`);
            if (seat) {
                seat.classList.add("contender");
            }
        });
    }

    function resetTableStats() {
        const seats = Array.from(document.querySelectorAll('.seat'))
        if (seats) {
            seats.forEach(seat => {
                seat.classList.remove("contender");
                const chancesElement = seat.querySelector('.chances');
                chancesElement.style.display = 'none';
                const nameElement = seat.querySelector('.seat-name');
                nameElement.style.display = 'block';
            });
        }
    }

    function createCardCode(id) {
        const suit = id.slice(0, 1);
        const rank = id.slice(id.length - 2);
        const rankSymbol = {
            's2': '2', 's3': '3', 's4': '4', 's5': '5',
            's6': '6', 's7': '7', 's8': '8', 's9': '9',
            '10': 'T', '11': 'J', '12': 'Q', '13': 'K', '14': 'A'
        }[rank];
        return rankSymbol + suit;
    }

    function extractHandData(hand) {
        const cards = hand.querySelectorAll('.card');
        const cardCodes = Array.from(cards, card => createCardCode(card.getAttribute('data-id')));
        return cardCodes.join('');
    }

    function compareFullHands(hands, deadHands) {
        if (controller) {
            controller.abort();
        }
        controller = new AbortController();

        const fullHandsDict = {};
        hands.forEach(hand => {
            if (hand.classList.contains('full')) {
                const handData = extractHandData(hand);
                fullHandsDict[hand.getAttribute('data-seat')] = handData;
                console.log(`${hand.getAttribute('data-seat')}: ${handData}`);
            }
        });

        console.log();

        const players = Object.keys(fullHandsDict).length;
        console.log(`Number of players: ${players}`);
        let deadCards = deadHands.flatMap(hand => extractHandData(hand)).join('');
        console.log(`Dead cards: ${deadCards}`);

        const url = `${urlPrefix}/compare-hands/`;
        const data = {
            num_players: players,
            players_hands: fullHandsDict,
            dead_cards: deadCards,
            max_simulations: 10000 * simulationMultiplier
        };

        fetch(url, {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify(data),
            signal: controller.signal
        })
        .then(response => response.json())
        .then(result => {
            console.log(result);
            updateResults(result.players, result.wins, result.ties);
        })
        .catch(error => {
            if (error.name === 'AbortError') {
                console.log('Previous request aborted');
            } else {
                console.error("Error:", error);
            }
        });
    }

    function smoothProgress(progressBar, targetValue) {
        let startValue = progressBar.value;
        let startTime = Date.now();

        function update() {
            let elapsedTime = Date.now() - startTime;
            let progress = Math.min(elapsedTime / 500, 1);
            progressBar.value = startValue + (targetValue - startValue) * progress;

            if (progress < 1) {
                requestAnimationFrame(update);
            }
        }

        update();
    }

    function compareDuelsOutcomes(hands, deadHands) {
        resetTableStats();
        if (controller) {
            controller.abort();
        }
        controller = new AbortController();
        document.querySelector('.main-content').classList.add('blocked');
        document.querySelector('.sidebar').classList.add('open');

        const fullHandsDict = {};
        hands.forEach(hand => {
            if (hand.classList.contains('full')) {
                const handData = extractHandData(hand);
                fullHandsDict[hand.getAttribute('data-seat')] = handData;
                console.log(`${hand.getAttribute('data-seat')}: ${handData}`);
            }
        });

        console.log();

        const players = Object.keys(fullHandsDict).length;
        console.log(`Number of players: ${players}`);
        let deadCards = deadHands.flatMap(hand => extractHandData(hand)).join('');
        console.log(`Dead cards: ${deadCards}`);

        const url = `${urlPrefix}/compare-pairs/`;
        const data = {
            num_players: players,
            players_hands: fullHandsDict,
            dead_cards: deadCards,
            max_simulations: 10000 * simulationMultiplier
        };

        const progressBar = document.querySelector('.duos-progress');
        progressBar.value = 0;

        fetch(url, {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify(data),
            signal: controller.signal
        })
        .then(async response => {
            const reader = response.body.getReader();
            let receivedLength = 0;
            let chunks = [];
            let textDecoder = new TextDecoder("utf-8");
            while(true) {
                const {done, value} = await reader.read();

                if (done) {
                    break;
                }

                chunks.push(value);
                receivedLength += value.length;

                const chunkText = textDecoder.decode(value, {stream: true});
                const messages = chunkText.split("\n").filter(msg => msg.trim() !== "");
                for (let i = 0; i < messages.length; i++) {
                    const msg = messages[i];
                    console.log("Message: " + msg);
                    try {
                        const data = JSON.parse(msg);
                        if (data.progress) {
                            smoothProgress(progressBar, data.progress);
                        } else if (data.results) {
                            processResults(data.results);
                            break;
                        }
                    } catch (e) {
                        console.error("Error parsing chunk:", e);
                    }
                }
            }
        })
        .catch(error => {
            if (error.name === 'AbortError') {
                console.log('Previous request aborted');
            } else {
                console.error("Error:", error);
                const errorSpan = document.getElementById('duels-err');
                errorSpan.style.display = 'block';
                errorSpan.textContent = `Error occurred: ${error}`;
            }
        });

        function processResults(results) {
            const list = document.querySelector('.sidebar-list');
            list.innerHTML = '';
            results.forEach((duel, index) => {
                const listItem = document.createElement('li');
                listItem.classList.add('sidebar-item');
                if (index === 0) {
                    updateDuelsOutcome([duel[0][0], duel[0][1]], [duel[1], duel[2]], [duel[3], duel[3]]);
                    listItem.classList.add('leader');
                }
                listItem.innerHTML = `
                    <span class="player-text">${duel[0][0]}</span> (<span class="victory-text">${duel[1].toFixed(2)}</span>%) vs 
                    <span class="player-text">${duel[0][1]}</span> (<span class="loss-text">${duel[2].toFixed(2)}</span>%), 
                    Tie: <span class="tie-text">${duel[3].toFixed(2)}</span>%
                `;
                listItem.addEventListener('click', () => {
                    updateDuelsOutcome([duel[0][0], duel[0][1]], [duel[1], duel[2]], [duel[3], duel[3]]);
                });
                list.appendChild(listItem);
            });
        }
    }

    function checkFullHands(addedToHand = -1, dead = false) {
        if (addedToHand.toString() !== "-1" || dead) {
            resetTableStats();
        }

        const orderedSeats = Array.from(document.querySelectorAll('.seat:not(.inactive):not(.dead)'))
            .sort((a, b) => parseInt(a.dataset.seat) - parseInt(b.dataset.seat));

        const deadSeats = Array.from(document.querySelectorAll('.seat.dead'));

        let filled = false;
        let fullHandsCount = 0;
        orderedSeats.forEach(seat => {
            const filledSlots = seat.querySelectorAll('.slot.filled').length;
            if (filledSlots === maxCardsPerHand) {
                seat.classList.add('full');
                fullHandsCount++;
                if (seat.dataset.seat === addedToHand.toString() && !dead) {
                    filled = true;
                }
            } else {
                seat.classList.remove('full');
            }
        });

        if (dead) {
            deadSeats.forEach(seat => {
                if (seat.dataset.seat === addedToHand.toString()) {
                    filled = true;
                }
            });
        }

        if (fullHandsCount >= 2 && addedToHand.toString() !== "-1" && filled) {
            compareFullHands(orderedSeats, deadSeats);
        }

        if (selectedSeat && selectedSeat.classList.contains('full')) {
            const nextActiveSeat = getNextActiveSeat(selectedSeat);
            if (nextActiveSeat) {
                updateSeatSelection(nextActiveSeat);
            }
        }
    }

    function getNextActiveSeat(currentSeat) {
        const orderedSeats = Array.from(document.querySelectorAll('.seat'))
            .sort((a, b) => parseInt(a.dataset.seat) - parseInt(b.dataset.seat));

        const currentSeatIndex = orderedSeats.findIndex(seat => seat === currentSeat);
        const activeSeats = orderedSeats.filter(seat => !(seat.classList.contains('inactive')));

        for (let i = currentSeatIndex + 1; i < activeSeats.length; i++) {
            if (!activeSeats[i].classList.contains('full')) {
                return activeSeats[i];
            }
        }
        for (let i = 0; i < currentSeatIndex; i++) {
            if (!activeSeats[i].classList.contains('full')) {
                return activeSeats[i];
            }
        }

        return null;
    }

    function setActiveHandsCount(count) {
        let updateRequired = false;
        const allSeats = Array.from(document.querySelectorAll('.seat'))
            .sort((a, b) => parseInt(a.dataset.seat) - parseInt(b.dataset.seat));

        allSeats.forEach(seat => {
            if (parseInt(seat.dataset.seat) > count) {
                seat.classList.add('inactive');
                seat.querySelectorAll('.card').forEach(card => {moveCardToDeck(card); updateRequired = true;});
                seat.querySelectorAll('.slot').forEach(slot => slot.classList.remove('filled'));
                seat.classList.remove('full');
                seat.classList.remove('dead');
            } else {
                seat.classList.remove('inactive');
            }
        });

        // Active hand update:
        if (selectedSeat && selectedSeat.classList.contains('inactive')) {
            const nextActiveSeat = Array.from(document.querySelectorAll('.seat:not(.inactive)'))
                .sort((a, b) => parseInt(a.dataset.seat) - parseInt(b.dataset.seat))
                .find(seat => !seat.classList.contains('full'));
            if (nextActiveSeat) {
                updateSeatSelection(nextActiveSeat);
            } else {
                updateSeatSelection(allSeats.find(seat => !seat.classList.contains('inactive')));
            }
        }

        if (updateRequired) {
            resetTableStats();
            const fullSeats = Array.from(document.querySelectorAll('.seat.full:not(.dead)'));
            const deadSeats = Array.from(document.querySelectorAll('.seat.dead'));

            if (fullSeats.length >= 2) {
               compareFullHands(fullSeats, deadSeats);
            }
        }
    }

    function setCardsInHand(cardsCount) {
        const prevMaxCards = maxCardsPerHand;
        maxCardsPerHand = cardsCount;
        let initiallyFullHands = document.querySelectorAll('.seat.full');
        const allSeats = document.querySelectorAll('.seat');
        allSeats.forEach(seat => {
            const slots = seat.querySelectorAll('.slot');
            slots.forEach((slot, index) => {
                if (index >= cardsCount) {
                    if (slot.classList.contains('filled')) {
                        moveCardToDeck(slot.firstChild);
                        slot.classList.remove('filled');
                    }
                    slot.style.display = 'none';
                } else {
                    slot.style.display = 'block';
                }
            });

            const filledSlots = seat.querySelectorAll('.slot.filled').length;
            if (filledSlots < cardsCount && seat.classList.contains('full')) {
                seat.classList.remove('full');
            }
        });

        if (initiallyFullHands.length >= 2 && cardsCount > prevMaxCards) {
            resetTableStats();
        }

        checkFullHands();

        let fullHands = document.querySelectorAll('.seat.full:not(.dead)');
        if (fullHands.length >= 2 && cardsCount < prevMaxCards) {
            resetTableStats();
            const deadSeats = Array.from(document.querySelectorAll('.seat.dead'));
            compareFullHands(fullHands, deadSeats);
        }
    }

    function clearHand(seatName) {
        const seat = document.querySelector(`.seat[data-seat="${seatName}"]`);
        if (seat) {
            const slots = seat.querySelectorAll('.slot');
            slots.forEach((slot) => {
                if (slot.classList.contains('filled')) {
                    moveCardToDeck(slot.firstChild);
                    slot.classList.remove('filled');
                }
            });
        }
    }

    function toggleDeadHand(seatName) {
        const seat = document.querySelector(`.seat[data-seat="${seatName}"]`);
        let num = parseInt(seatName, 10);
        num = isNaN(num) ? -1 : num;

        if (seat) {
            seat.classList.toggle('dead');
        }
        if (seat.classList.contains('dead')) {
            seat.classList.remove('full');
            checkFullHands(num, true);
        }
        else {
            checkFullHands(num);
        }
    }

    function setCookie(name, value, days=30) {
        var expires = "";
        if (days) {
            var date = new Date();
            date.setTime(date.getTime() + (days * 24 * 60 * 60 * 1000));
            expires = "; expires=" + date.toUTCString();
        }
        document.cookie = name + "=" + (value || "") + expires + "; path=/";
    }

    function getCookie(name) {
        var nameEQ = name + "=";
        var ca = document.cookie.split(';');
        for (var i = 0; i < ca.length; i++) {
            var c = ca[i];
            while (c.charAt(0) == ' ') c = c.substring(1, c.length);
            if (c.indexOf(nameEQ) == 0) return c.substring(nameEQ.length, c.length);
        }
        return null;
    }

    document.querySelectorAll('.seat').forEach(seat => {
        seat.addEventListener('click', (event) => {
            updateSeatSelection(seat);
        });
    });

    document.querySelectorAll('.seat .slot').forEach(slot => {
        slot.addEventListener('click', (event) => {
            if (slot.classList.contains('filled')) {
                slot.classList.remove('filled');
                if (slot.firstChild) {
                    moveCardToDeck(slot.firstChild);
                } else {
                    console.error('Error: Empty filled slot clicked');
                }
            }
        });
    });

    document.querySelectorAll('.seat').forEach(seat => {
        const seatName = seat.dataset.seat;
        const returnCardsButton = seat.querySelector('.return-cards');
        if (returnCardsButton) {
            returnCardsButton.addEventListener('click', () => {
                clearHand(seatName);
            });
        }
    });

    document.querySelectorAll('.seat').forEach(seat => {
        const seatName = seat.dataset.seat;
        const makeDeadButton = seat.querySelector('.make-dead');
        if (makeDeadButton) {
            makeDeadButton.addEventListener('click', () => {
                toggleDeadHand(seatName);
            });
        }
    });

    document.querySelectorAll('.deck .card').forEach(card => {
        card.addEventListener('click', (event) => {
            if (card.closest('.deck') && !selectedSeat.classList.contains('full')) {
                moveCardToSeat(card, selectedSeat);
            } else if (card.closest('.deck')) {
                const nextActiveSeat = getNextActiveSeat(selectedSeat);
                if (nextActiveSeat) {
                    updateSeatSelection(nextActiveSeat);
                    moveCardToSeat(card, nextActiveSeat);
                }
            }
        });
    });

    document.querySelector('.calculator-button').addEventListener('click', () => {
        const fullSeats = Array.from(document.querySelectorAll('.seat.full:not(.dead)'));
        const deadSeats = Array.from(document.querySelectorAll('.seat.dead'));

        if (fullSeats.length < 3) {
            alert("Duel outcomes calculations are only available when 3 or more seats are full.");
            return;
        }

        compareDuelsOutcomes(fullSeats, deadSeats);
    });

    document.querySelector('.close-button').addEventListener('click', function() {
        resetTableStats();

        if (controller) {
            controller.abort();
        }

        document.querySelector('.main-content').classList.remove('blocked');
        document.querySelector('.sidebar').classList.remove('open');
        document.getElementById('duels-err').style.display = 'none';

        const list = document.querySelector('.sidebar-list');
        while (list.firstChild) {
            list.removeChild(list.firstChild);
        }

        const fullSeats = Array.from(document.querySelectorAll('.seat.full:not(.dead)'));
        const deadSeats = Array.from(document.querySelectorAll('.seat.dead'));

        if (fullSeats.length >= 2) {
           compareFullHands(fullSeats, deadSeats);
        }
    });

    document.querySelectorAll('.rules-button').forEach(button => {
        button.addEventListener('click', (event) => {
            document.querySelectorAll('.rules-button.active').forEach(activeButton => {
                activeButton.classList.remove('active');
            });
            button.classList.add('active');
            const cardsCount = parseInt(button.getAttribute('data-value'), 10);
            setCardsInHand(cardsCount);
            setCookie('cardsCount', cardsCount);
        });
    });

    document.getElementById('player-number-slider').addEventListener('input', (event) => {
        const playerCount = parseInt(event.target.value, 10);
        setActiveHandsCount(playerCount);
        setCookie('playerCount', playerCount);
    });

    const savedCardsCount = getCookie('cardsCount') || '5';
    const savedPlayerCount = getCookie('playerCount') || '8';

    document.querySelector(`.rules-button[data-value="${savedCardsCount}"]`).click();
    document.getElementById('player-number-slider').value = savedPlayerCount;
    document.getElementById('player-number-slider').dispatchEvent(new Event('input'));
});
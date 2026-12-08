//Funcion para mostrar logs en el HTML
function addLog(message) {
    const logContainer = document.getElementById("GameLog");
    if (!logContainer) return;
    
    
    const newLog = document.createElement("li");

    // Agregamos la hora al mensaje para dar efecto de registro 
    const time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    newLog.innerHTML = `<strong>[${time}]</strong> ${message}`;

    logContainer.appendChild(newLog);
    logContainer.scrollTop = logContainer.scrollHeight; // Auto-scroll
}

//Funcion para detener el funcionamiento del juego para que cada turno ocupe cierta cantidad de tiempo
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));


//Rango de cartas y palos
const Suits = ["H", "S", "D", "C"];
const Ranks = ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"];
//Fichas que tendra cada jugador al inicio
var Chips = 1000;
//Jugadores
var P1;
var P2;
var P3;
var P4;

//Orden de turnos
var Order = [];

var P1Index;

//Bote
var pot = 0;

//Apuesta actual
var CurrentBet = 0;

//Lista de jugadores
var PlayerList = [];

//Fases del juego
var Phase = 1;
var PhaseNames= ["Pre-flop", "Flop", "Turn", "River"];

//Baraja de cartas
var Deck = [];

var pivot = -1;

//Turnos restantes para cambiar de fase, se resetea al subir la apuesta
var RemainingTurns = 0;

//Cartas comunitarias
var TableCards = [];

//Barajar cartas
function shuffleDeck(Deck) {
    for (let i = Deck.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [Deck[i], Deck[j]] = [Deck[j], Deck[i]];
    }
    return Deck;
}

class PlayerTemplate {
    constructor(Id) {
        this.Id = Id;
        this.Chips = 1000;
        this.Hand = [];
        this.Bet = 0;
    }
}

const rankValues = { "2": 2, "3": 3, "4": 4, "5": 5, "6": 6, "7": 7, "8": 8, "9": 9, "10": 10, "J": 11, "Q": 12, "K": 13, "A": 14 };

function evaluateHand(cardsList) {
    let cards = cardsList.map(c => {
        let suit = c.slice(-1);
        let rankStr = c.slice(0, -1);
        return { rank: rankValues[rankStr], suit: suit, original: c };
    });
    
    // Ordenar de mayor a menor rango
    cards.sort((a, b) => b.rank - a.rank);

    let rankCounts = {};
    for (let c of cards) {
        rankCounts[c.rank] = (rankCounts[c.rank] || 0) + 1;
    }

    let suitCounts = {};
    let flushSuit = null;
    for (let c of cards) {
        suitCounts[c.suit] = (suitCounts[c.suit] || 0) + 1;
        if (suitCounts[c.suit] >= 5) {
            flushSuit = c.suit;
        }
    }

    function getStraightRanks(rankSet) {
        let uniqueRanks = [...new Set(rankSet)].sort((a, b) => b - a);
        if (uniqueRanks.includes(14)) uniqueRanks.push(1); // El as puede ser bajo
        
        for (let i = 0; i <= uniqueRanks.length - 5; i++) {
            if (uniqueRanks[i] - uniqueRanks[i+4] === 4) {
                return uniqueRanks.slice(i, i+5);
            }
        }
        return null;
    }

    // Escalera de Color
    if (flushSuit) {
        let flushCards = cards.filter(c => c.suit === flushSuit).map(c => c.rank);
        let sfRanks = getStraightRanks(flushCards);
        if (sfRanks) {
            return { score: 8, values: sfRanks, name: "Escalera de Color" };
        }
    }

    let countsArr = Object.keys(rankCounts).map(r => ({ rank: parseInt(r), count: rankCounts[r] }));
    countsArr.sort((a, b) => b.count - a.count || b.rank - a.rank);

    // Poker
    if (countsArr[0].count === 4) {
        let fourRank = countsArr[0].rank;
        let kicker = cards.find(c => c.rank !== fourRank).rank;
        return { score: 7, values: [fourRank, kicker], name: "Poker" };
    }

    // Full House
    if (countsArr[0].count === 3 && countsArr.length > 1 && countsArr[1].count >= 2) {
        return { score: 6, values: [countsArr[0].rank, countsArr[1].rank], name: "Full House" };
    }

    // Color
    if (flushSuit) {
        let flushCards = cards.filter(c => c.suit === flushSuit).map(c => c.rank).slice(0, 5);
        return { score: 5, values: flushCards, name: "Color" };
    }

    // Escalera
    let strRanks = getStraightRanks(cards.map(c => c.rank));
    if (strRanks) {
        return { score: 4, values: strRanks, name: "Escalera" };
    }

    // Trio
    if (countsArr[0].count === 3) {
        let threeRank = countsArr[0].rank;
        let kickers = cards.filter(c => c.rank !== threeRank).map(c => c.rank).slice(0, 2);
        return { score: 3, values: [threeRank, ...kickers], name: "Trío" };
    }

    // Doble Pareja
    if (countsArr[0].count === 2 && countsArr.length > 1 && countsArr[1].count === 2) {
        let p1 = countsArr[0].rank;
        let p2 = countsArr[1].rank;
        let kicker = cards.find(c => c.rank !== p1 && c.rank !== p2).rank;
        return { score: 2, values: [p1, p2, kicker], name: "Doble Pareja" };
    }

    // Pareja
    if (countsArr[0].count === 2) {
        let pRank = countsArr[0].rank;
        let kickers = cards.filter(c => c.rank !== pRank).map(c => c.rank).slice(0, 3);
        return { score: 1, values: [pRank, ...kickers], name: "Pareja" };
    }

    // Carta Alta
    let hCards = cards.map(c => c.rank).slice(0, 5);
    return { score: 0, values: hCards, name: "Carta Alta" };
}

async function StartGame() {
    ResetInterface();
    let startBtn = document.querySelector("#btn-container button");
    if (startBtn) startBtn.innerHTML = "Reiniciar Juego";

    const logContainer = document.getElementById("GameLog");
    if (logContainer) logContainer.innerHTML = "";
    document.getElementById("Chips").innerHTML = 1000;

    addLog("--- Nuevo juego iniciado ---");

    //Reiniciar jugadores
    Order = [];
    P1 = new PlayerTemplate(1);
    P2 = new PlayerTemplate(2);
    P3 = new PlayerTemplate(3);
    P4 = new PlayerTemplate(4);
    PlayerList = [P1, P2, P3, P4];
    Phase= 1;

    await NewRound();
}

function ReloadPage(){
    location.reload();
}


function checkEliminations() {
    let Buttons = document.getElementById("btn-container");
    
    // Eliminar jugadores sin fichas
    for (let i = PlayerList.length - 1; i >= 0; i--) {
        if (PlayerList[i].Chips <= 0) {
            addLog(`El jugador ${PlayerList[i].Id} se ha quedado sin fichas y ha sido eliminado.`);
            PlayerList.splice(i, 1);
        }
    }

    let isP1Alive = PlayerList.some(p => p.Id === 1);

    Buttons.innerHTML = "<button class='btn-primary' onclick='StartGame()'>Reiniciar Juego</button>";

    if (!isP1Alive) {
        addLog(`Has perdido todas tus fichas. GAME OVER.`);
    } else if (PlayerList.length === 1 && PlayerList[0].Id === 1) {
        addLog(`¡Felicidades! Todos los oponentes han sido eliminados. ¡HAS GANADO EL JUEGO!`);
    } else {
        // La partida continúa
        Buttons.innerHTML += " <button class='btn-primary' onclick='NextRound()'>Siguiente ronda</button>";
    }
}

async function NewRound() {
    for (let p of PlayerList) {
        p.Hand = [];
        p.Bet = 0;
    }

    TableCards = [];

    pot = 0;
    document.getElementById("Pot").innerHTML = 0;
    //Reiniciar mesa
    let FlopCards = document.getElementById("TableCards");
    FlopCards.innerHTML = "";


    //Crear una baraja de cartas
    Deck = [];
    for (let i = 0; i < Suits.length; i++) {
        for (let j = 0; j < Ranks.length; j++) {
            Deck.push(Ranks[j] + Suits[i]);
        }
    }

    Deck = shuffleDeck(Deck);


    //Repartir cartas
    for (let i = 0; i < 2; i++) {
        for (let p of PlayerList) {
            p.Hand.push(Deck.pop());
        }
    }
    
    addLog("Se han repartido las manos...");

    //renderizar mano
    const P1Cards = document.getElementById("Hand");
    P1Cards.innerHTML = "";
    console.log(P1.Hand.length);
    for (let i = 0; i < P1.Hand.length; i++) {
        P1Cards.innerHTML += "<img src='Cards/" + P1.Hand[i] + ".png' class='Card'>";
        P1Cards.innerHTML += " ";
    }


    //determinar quien es la ciega pequeña
    let SmallBlind = Math.floor(Math.random() * PlayerList.length);
    let BigBlind = (SmallBlind + 1) % PlayerList.length;

    addLog(`Jugador ${PlayerList[SmallBlind].Id} es Ciega Pequeña y Jugador ${PlayerList[BigBlind].Id} es Ciega Grande.`);

    //determinar orden de turnos
    Order = [];
    let i = SmallBlind;
    while (i < PlayerList.length) {
        Order.push(PlayerList[i]);
        i++;
    }

    i = 0;
    while (i < SmallBlind) {
        Order.push(PlayerList[i]);
        i++;
    }

    //Encontrar indice de P1
    P1Index = Order.findIndex(p => p.Id === 1);

    console.log(P1Index);

    //Apuestan las ciegas
    j = 0;

    let sbAmount = Math.min(10, Order[j].Chips);
    Bet(sbAmount);
    CurrentBet = sbAmount;
    addLog(`La ciega pequeña (Jugador ${Order[j].Id}) apuesta ${sbAmount} fichas.`);
    UpdateChips();
    UpdatePot();

    j++;

    if (j < Order.length) {
        let bbAmount = Math.min(20, Order[j].Chips);
        Bet(bbAmount);
        if (bbAmount > CurrentBet) CurrentBet = bbAmount;
        addLog(`La ciega grande (Jugador ${Order[j].Id}) apuesta ${bbAmount} fichas.`);
        UpdateChips();
        UpdatePot();
        j++;
        if (j >= Order.length){
            j = 0;
        }
    }

    console.log(Order);

    //Fase de apuestas

    //Se establece el numero de turnos restantes
    RemainingTurns = Order.length;

    await BetPhase();
}

function Bet(Amount) {
    let actualBet = Math.min(Amount, Order[j].Chips);
    Order[j].Chips -= actualBet;
    pot += actualBet;
    Order[j].Bet += actualBet;
    return actualBet; // Devuelve la cantidad real apostada
}

async function BetPhase() {
    while (RemainingTurns > 0) {

        addLog(`--- Turno del jugador ${Order[j].Id} ---`);

        if (Order.length == 1) {

            addLog(`--- El jugador ${Order[0].Id} gana la ronda por abandono ---`);
            Order[0].Chips += pot;
            addLog(`El jugador ${Order[0].Id} se lleva el bote de ${pot} fichas.`);
            
            checkEliminations();

            let GameContainer = document.getElementById("GameContainer");

            HandContainerHTML = "<div id='OpponentsHands'>";
            for(let i=1; i<PlayerList.length; i++) {

                HandContainerHTML += `<h2>Mano de ${PlayerList[i].Id}</h2>`;
                HandContainerHTML += `<div id='P${PlayerList[i].Id}Hand' class='HandContainer'>`;
                HandContainerHTML += `<img src='Cards/${PlayerList[i].Hand[0]}.png' class='Card'>`;
                HandContainerHTML += `<img src='Cards/${PlayerList[i].Hand[1]}.png' class='Card'>`;
                HandContainerHTML += `</div>`;
            }

            HandContainerHTML += "</div>";

            GameContainer.innerHTML += HandContainerHTML;

            //Fin de la funcion hasta que el usuario elija una opcion
            return;
        }

        if (j == P1Index) {

            const Menu = document.getElementById("Mini-menu");
            let Difference = Math.abs(CurrentBet - Order[j].Bet);

            Menu.innerHTML = "";

            // Información sobre la apuesta actual
            let infoUI = Difference > 0 
                ? `<p class="bet-info-text">Necesitas <strong>${Difference}</strong> fichas para igualar.</p>`
                : `<p class="bet-info-text">No hay apuestas. Puedes pasar.</p>`;
            
            Menu.innerHTML += infoUI;
            Menu.innerHTML += "<button onclick='Fold()'>Foldear</button>";
            
            // Cambiar texto de Igualar a Pasar si no hay apuesta
            let callText = Difference > 0 ? "Igualar apuesta" : "Pasar";
            Menu.innerHTML += `<button onclick='Call()'>${callText}</button>`;

            if (Difference < Order[j].Chips) {
                Menu.innerHTML += "<button onclick='Raise()'>Subir apuesta</button>";
            }

            return;

        } else {
            // Delay para que el ojo humano pueda ver la jugada
            await sleep(1000);
            await IA_Turn();
        }


        j++;


        //Si se llega al final de la ronda de apuestas, se reinicia el indice
        if (j == Order.length) {
            j = 0;
        }
    }

    addLog(`Se acaba la ronda de apuestas del ${PhaseNames[Phase-1]}.`);

    Phase++;

    if (Phase == 2) {
        RemainingTurns = Order.length;
        await Flop();
    } else if (Phase == 3) {
        RemainingTurns = Order.length;
        await Turn();
    } else if (Phase == 4) {
        RemainingTurns = Order.length;
        await River();
    } else if (Phase == 5) {
        Showdown();
    }
}

async function Flop() {
    //Hacer flop
    for (let i = 0; i < 3; i++) {
        TableCards.push(Deck.pop());
    }

    console.log(TableCards)
    addLog(`Flop revelado sobre la mesa.`);

    //renderizar flop
    FlopCards = document.getElementById("TableCards");
    for (let i = 0; i < TableCards.length; i++) {
        FlopCards.innerHTML += "<img src='Cards/" + TableCards[i] + ".png' class='Card'>";
        FlopCards.innerHTML += " ";
    }

    await BetPhase();
}

async function Turn() {
    //Hacer turn
    TableCards.push(Deck.pop());

    addLog(`Turn revelado sobre la mesa.`);

    //renderizar turn
    TurnCard = document.getElementById("TableCards");

    TurnCard.innerHTML += "<img src='Cards/" + TableCards[3] + ".png' class='Card'>";

    await BetPhase();
}

async function River() {
    //Hacer river
    TableCards.push(Deck.pop());

    addLog(`River revelado sobre la mesa.`);

    //renderizar river
    RiverCard = document.getElementById("TableCards");

    RiverCard.innerHTML += "<img src='Cards/" + TableCards[4] + ".png' class='Card'>";

    await BetPhase();
}

function Showdown() {
    addLog(`--- Se revelan las cartas ---`);

    let GameContainer = document.getElementById("GameContainer");

    let HandContainerHTML = "<div id='OpponentsHands'>";
    for(let i=1; i<PlayerList.length; i++) {
        // Render only active players excluding player 1 if they want visual distinction, but let's render everyone still active to see their cards.
        // Actually, original code rendered 1 to length (opponents). Let's stick to original UI for cards
        HandContainerHTML += `<h2>Mano de ${PlayerList[i].Id}</h2>`;
        HandContainerHTML += `<div id='P${PlayerList[i].Id}Hand' class='HandContainer'>`;
        HandContainerHTML += `<img src='Cards/${PlayerList[i].Hand[0]}.png' class='Card'>`;
        HandContainerHTML += `<img src='Cards/${PlayerList[i].Hand[1]}.png' class='Card'>`;
        HandContainerHTML += `</div>`;

    }
    HandContainerHTML += "</div>";

    GameContainer.innerHTML += HandContainerHTML;

    // ----- LOGICA EVALUACION MANOS -----
    let bestScore = -1;
    let winners = [];

    for (let player of Order) {
        let sevenCards = player.Hand.concat(TableCards);
        let handResult = evaluateHand(sevenCards);
        player.handResult = handResult;
        addLog(`El jugador ${player.Id} tiene ${handResult.name}.`);
        
        if (handResult.score > bestScore) {
            bestScore = handResult.score;
            winners = [player];
        } else if (handResult.score === bestScore) {
            // Desempate usando kicker
            let tieBreak = 0;
            for(let i=0; i<handResult.values.length; i++) {
                if (handResult.values[i] > winners[0].handResult.values[i]) {
                    tieBreak = 1;
                    break;
                } else if (handResult.values[i] < winners[0].handResult.values[i]) {
                    tieBreak = -1;
                    break;
                }
            }
            if (tieBreak === 1) {
                winners = [player];
            } else if (tieBreak === 0) {
                winners.push(player);
            }
        }
    }

    if (winners.length === 1) {
        addLog(`¡El jugador ${winners[0].Id} gana el bote de ${pot} con ${winners[0].handResult.name}!`);
        winners[0].Chips += pot;
    } else {
        let winnerNames = winners.map(p => p.Id).join(", ");
        let splitAmount = Math.floor(pot / winners.length);
        addLog(`¡Empate entre los jugadores ${winnerNames}! Se reparten ${splitAmount} fichas cada uno.`);
        for (let w of winners) {
            w.Chips += splitAmount;
        }
    }

    UpdateChips();

    checkEliminations();
}

function UpdateChips() {
    if (P1Index == j) {
        document.getElementById("Chips").innerHTML = P1.Chips;
    }
}

function UpdatePot() {
    document.getElementById("Pot").innerHTML = pot;
}


//IA
async function IA_Turn() {
    let bot = Order[j];
    let Difference = CurrentBet - bot.Bet;
    let availableCards = bot.Hand.concat(TableCards);
    let handResult = evaluateHand(availableCards);
    
    // Clasificacion de fuerza (0 a 2)
    // 0: Baja, 1: Media, 2: Alta
    let strength = 0;
    
    if (Phase === 1) {
        // Pre-flop (2 cartas)
        if (handResult.score >= 1 || handResult.values[0] >= 12) { // Pareja, o Reina/Rey/As
            strength = 2; // Alta pre-flop
        } else if (handResult.values[0] >= 10) { // Menor premium (10, J)
            strength = 1;
        } else {
            strength = 0;
        }
    } else {
        // Post-flop (5-7 cartas)
        if (handResult.score >= 3 || (handResult.score === 2) || (handResult.score === 1 && handResult.values[0] >= 11)) {
            // Trio+, Doble Pareja, o Pareja Alta
            strength = 2;
        } else if (handResult.score === 1 || (handResult.score === 0 && handResult.values[0] >= 12)) {
            // Pareja baja o Carta alta premium (puede ser proyecto pero simplificado)
            strength = 1;
        } else {
            strength = 0;
        }
    }

    let rnd = Math.random(); 
    let betRatio = Difference / bot.Chips;
    let raiseAmount = Math.max(10, Math.floor(pot * 0.3)); 
    
    if (bot.Chips <= Difference) {
        raiseAmount = 0;
    } else if (bot.Chips < Difference + raiseAmount) {
        raiseAmount = bot.Chips - Difference;
    }

    let executeRaise = async (amount) => {
        if (amount > 0) {
            await Raise(amount);
        } else {
            await Call();
        }
    };

    if (strength === 2) {
        // Mano Fuerte
        if (Difference === 0) { 
            if (rnd < 0.2) {
                await Call();
            } else {
                await executeRaise(raiseAmount);
            }
        } else { 
            if (rnd < 0.6) {
                await executeRaise(raiseAmount);
            } else {
                await Call();
            }
        }
    } else if (strength === 1) {
        // Mano Media
        if (Difference === 0) {
            if (rnd < 0.5) {
                await executeRaise(10);
            } else {
                await Call();
            }
        } else {
            if (betRatio > 0.4) { 
                await Fold();
            } else if (rnd < 0.8) {
                await Call();
            } else {
                await executeRaise(10);
            }
        }
    } else {
        // Mano Baja
        if (Difference === 0) {
            if (rnd < 0.8) {
                await Call();
            } else {
                await executeRaise(10);
            }
        } else {
            if (betRatio < 0.1 && rnd < 0.15) {
                await Call();
            } else if (rnd < 0.05) {
                await executeRaise(Math.max(10, Math.floor(pot * 0.2)));
            } else {
                await Fold();
            }
        }
    }
}

//Funcion para saber si el jugador actual es P1
function IsUser() {
    return j == P1Index;
}


//Acciones
async function Fold() {
    addLog(`El jugador ${Order[j].Id} foldea.`);
    Order.splice(j, 1);
    let IsPlayer1 = IsUser();
    RemainingTurns--;

    //Si el jugador que foldea es P1
    if (IsPlayer1) {
        P1Index = -1;
    } else if (j < P1Index) {
        P1Index--;
    }

    document.getElementById("Mini-menu").innerHTML = "";

    j--;

    if (IsPlayer1) {
        j++;
        if (j >= Order.length) {
            j = 0;
        }
        await BetPhase();
    }
}

async function Call() {
    let Difference = Math.abs(CurrentBet - Order[j].Bet);
    let IsPlayer1 = IsUser();
    
    if (Order[j].Chips <= Difference && Order[j].Chips > 0) {
        addLog(`¡El jugador ${Order[j].Id} hace ALL-IN con sus últimas ${Order[j].Chips} fichas!`);
    } else if (Order[j].Chips == 0) {
        addLog(`El jugador ${Order[j].Id} está All-In y se mantiene en la ronda.`);
    } else {
        addLog(`El jugador ${Order[j].Id} iguala la apuesta (Agregando ${Difference} fichas).`);
    }

    RemainingTurns--;

    // Se limpia menú por si acaso es el jugador
    document.getElementById("Mini-menu").innerHTML = "";

    Bet(Difference);
    UpdateChips();
    UpdatePot();

    if (IsPlayer1) {

        //Avanzar turno
        j++;
        if (j >= Order.length) {
            j = 0;
        }

        await BetPhase();
    }
}

//Aumentar apuesta
async function Raise(Amount) {

    let IsPlayer1 = IsUser();

    if (IsPlayer1) {
        document.getElementById("RaiseModal").style.display = "flex";
        //Cantidad minima a apostar
        let MinRaise = Math.abs(CurrentBet - Order[j].Bet) + 1;
        let InputAmount = document.getElementById("RaiseAmount");
        InputAmount.value = MinRaise;
        InputAmount.min = MinRaise;
        InputAmount.focus();
    } else {
        
        //Saca la diferencia entre la apuesta actual y la apuesta del jugador
        let Difference = Math.abs(CurrentBet - Order[j].Bet);

        let totalAction = Difference + Amount;
        if (Order[j].Chips <= totalAction) {
            addLog(`¡El jugador ${Order[j].Id} sube la apuesta haciendo ALL-IN con sus ${Order[j].Chips} fichas!`);
        } else {
            addLog(`El jugador ${Order[j].Id} sube la apuesta con ${Amount} fichas extras (Total acumulado: ${CurrentBet + Amount}).`);
        }

        //Iguala la apuesta y suma la cantidad a subir
        Bet(Difference + Amount);
        CurrentBet += Amount;

        //Reinicia los turnos
        RemainingTurns = Order.length;

    }

    UpdateChips();
    UpdatePot();
}

function CloseRaiseModal() {
    document.getElementById("RaiseModal").style.display = "none";
}

async function ConfirmRaise() {
    const amountVal = document.getElementById("RaiseAmount").value;
    const amount = parseInt(amountVal);

    if (isNaN(amount) || amount <= 0) {
        alert("Introduce una cantidad válida.");
        return;
    }

    const currentPlayer = Order[j];
    if (amount > currentPlayer.Chips) {
        alert("No tienes suficientes fichas para esta apuesta.");
        return;
    }

    let Difference = Math.abs(CurrentBet - Order[j].Bet);
    if (amount <= Difference) {
        alert(`Debes subir la apuesta al menos ${Difference} fichas.`);
        return;
    }

    CloseRaiseModal();

    RemainingTurns = Order.length;
    if (amount === currentPlayer.Chips) {
        addLog(`¡El jugador ${currentPlayer.Id} hace ALL-IN con sus ${amount} fichas!`);
    } else {
        addLog(`El jugador ${currentPlayer.Id} pone en la mesa ${amount} fichas.`);
    }
    
    CurrentBet = currentPlayer.Bet + amount;
    Bet(amount);
    
    UpdateChips();
    UpdatePot();

    let IsPlayer1 = IsUser();

    document.getElementById("Mini-menu").innerHTML = "";
    j++;
    if (j >= Order.length) {
        j = 0;
    }

    if (IsPlayer1) {
        await BetPhase();
    }
}

function ResetInterface(){
    let Buttons = document.getElementById("btn-container");
    Buttons.innerHTML = "<button class='btn-primary' onclick='ReloadPage()'>Reiniciar Juego</button>";
    
    let oppHands = document.getElementById("OpponentsHands");
    if (oppHands) {
        oppHands.remove();
    }
    
}

async function NextRound() {
    
    ResetInterface();
    
    pot = 0;
    j = 0;
    Order = [];
    Phase = 1;

    UpdateChips();
    UpdatePot();

    await NewRound();
}
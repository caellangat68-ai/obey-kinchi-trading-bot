
"use strict";

/* =========================================
   OBEY KINCHI TRADING BOT
   Deriv Demo - Read-only Market Analysis
   Developer: Cael Langat (Obey Kinchi)
   God First 🙏
   NO TRADE EXECUTION
========================================= */

const APP_ID = "33YEgeMEMABjNTsoZWWU5";
const WS_URL = `wss://ws.derivws.com/websockets/v3?app_id=${APP_ID}`;

let socket = null;
let authorized = false;
let selectedSymbol = "";
let tickSubscription = null;
let balanceSubscription = null;
let tickCount = 0;
let lastDigit = null;
let sampleDigits = [];

const $ = id => document.getElementById(id);

const statusText = $("status");
const balanceText = $("balance");
const tokenInput = $("apiToken");
const connectButton = $("connectButton");
const analysisBox = $("analysis");
const marketText = $("selectedMarket");
const historyBox = $("tradeHistory");

function setStatus(message) {
  if (statusText) statusText.textContent = message;
}

function updateAnalysis(message) {
  if (analysisBox) analysisBox.textContent = message;
}

function addActivity(message) {
  if (!historyBox) return;

  const item = document.createElement("div");
  item.textContent =
    new Date().toLocaleTimeString() + " — " + message;

  historyBox.prepend(item);
}

function sendRequest(data) {
  if (!socket || socket.readyState !== WebSocket.OPEN) {
    setStatus("WebSocket is not connected.");
    return;
  }

  socket.send(JSON.stringify(data));
}

function connectDeriv() {
  const token = tokenInput?.value.trim();

  if (!token) {
    setStatus("Please enter your Deriv API token.");
    return;
  }

  if (authorized) {
    disconnectDeriv();
    return;
  }

  if (socket) {
    socket.close();
    socket = null;
  }

  setStatus("Connecting to Deriv...");
  connectButton.disabled = true;

  try {
    socket = new WebSocket(WS_URL);

    socket.onopen = () => {
      setStatus("Server connected. Authorizing account...");

      sendRequest({
        authorize: token,
        req_id: 1
      });
    };

    socket.onmessage = event => {
      let data;

      try {
        data = JSON.parse(event.data);
      } catch {
        setStatus("Invalid server response.");
        return;
      }

      if (data.error) {
        setStatus("Error: " + data.error.message);
        addActivity("Error: " + data.error.message);

        if (data.msg_type === "authorize") {
          authorized = false;
          connectButton.disabled = false;
        }
        return;
      }

      if (data.msg_type === "authorize") {
        authorized = true;

        setStatus("Demo account connected successfully.");
        connectButton.textContent = "DISCONNECT ACCOUNT";
        connectButton.disabled = false;

        addActivity("Deriv account authorized.");

        sendRequest({
          balance: 1,
          subscribe: 1,
          req_id: 2
        });

        if (selectedSymbol) subscribeTicks();
      }

      if (data.msg_type === "balance") {
        const balance = data.balance;

        if (balance && balanceText) {
          balanceText.textContent =
            `${balance.currency} ${Number(balance.balance).toFixed(2)}`;
        }
      }

      if (data.msg_type === "tick") {
        processTick(data.tick);
      }
    };

    socket.onerror = () => {
      setStatus("Network or WebSocket connection error.");
      connectButton.disabled = false;
    };

    socket.onclose = () => {
      authorized = false;
      tickSubscription = null;
      balanceSubscription = null;

      setStatus("Not connected");

      connectButton.disabled = false;
      connectButton.textContent = "CONNECT DEMO ACCOUNT";
    };

  } catch (error) {
    setStatus("Connection error: " + error.message);
    connectButton.disabled = false;
  }
}

function disconnectDeriv() {
  if (socket) {
    socket.close();
  }

  socket = null;
  authorized = false;
  tickSubscription = null;

  setStatus("Disconnected.");
  connectButton.disabled = false;
  connectButton.textContent = "CONNECT DEMO ACCOUNT";
}

function selectMarket(element) {
  selectedSymbol = element.dataset.symbol;

  document.querySelectorAll(".market").forEach(market => {
    market.classList.remove("active");
  });

  element.classList.add("active");

  if (marketText) {
    marketText.textContent =
      "Market: " + element.textContent.trim();
  }

  if (authorized) subscribeTicks();
}

function subscribeTicks() {
  if (!authorized || !selectedSymbol) {
    setStatus("Connect and select a market first.");
    return;
  }

  if (tickSubscription) {
    sendRequest({ forget: tickSubscription });
    tickSubscription = null;
  }

  tickCount = 0;
  sampleDigits = [];

  sendRequest({
    ticks: selectedSymbol,
    subscribe: 1,
    req_id: 3
  });

  updateAnalysis("Waiting for live ticks...");
  setStatus("Market analysis running.");
}

function processTick(tick) {
  if (!tick) return;

  tickSubscription = tick.id || tickSubscription;

  tickCount++;

  const precision = Number(tick.pip_size ?? 2);
  const price = Number(tick.quote).toFixed(precision);

  lastDigit = Number(price.replace(".", "").slice(-1));

  sampleDigits.push(lastDigit);

  if (sampleDigits.length > 1000) {
    sampleDigits.shift();
  }

  const strategy = $("strategy")?.value || "EVEN";
  const target = Number($("targetDigit")?.value || 5);

  let classification = "Waiting";

  switch (strategy) {
    case "EVEN":
      classification = lastDigit % 2 === 0 ? "EVEN" : "ODD";
      break;

    case "ODD":
      classification = lastDigit % 2 !== 0 ? "ODD" : "EVEN";
      break;

    case "OVER":
      classification = lastDigit > 5 ? "OVER 5" : "NOT OVER 5";
      break;

    case "UNDER":
      classification = lastDigit < 4 ? "UNDER 4" : "NOT UNDER 4";
      break;

    case "MATCHES":
      classification = lastDigit === target ? "MATCH" : "NO MATCH";
      break;

    case "DIFFERS":
      classification = lastDigit !== target ? "DIFFER" : "MATCH";
      break;
  }

  updateAnalysis(
    `Market: ${selectedSymbol}
Last price: ${price}
Last digit: ${lastDigit}
Strategy: ${strategy}
Classification: ${classification}
Ticks received: ${tickCount}
Sample size: ${sampleDigits.length}
Mode: Analysis only — no trades`
  );

  const tickCounter = $("ticksReceived");
  if (tickCounter) tickCounter.textContent = tickCount;

  const digitDisplay = $("lastDigit");
  if (digitDisplay) digitDisplay.textContent = lastDigit;

  const sampleDisplay = $("sampleSize");
  if (sampleDisplay) sampleDisplay.textContent = sampleDigits.length;
}

function startAnalysis() {
  if (!authorized) {
    setStatus("Connect your Demo account first.");
    return;
  }

  if (!selectedSymbol) {
    setStatus("Select a market first.");
    return;
  }

  subscribeTicks();
}

function stopAnalysis() {
  if (tickSubscription) {
    sendRequest({ forget: tickSubscription });
  }

  tickSubscription = null;

  setStatus("Analysis stopped. Account remains connected.");
  updateAnalysis("Market analysis stopped. No trades placed.");
}

function saveSettings() {
  setStatus("Planning settings saved for this session.");
  addActivity("Risk planning settings saved.");
}

// Connect button
connectButton?.addEventListener("click", connectDeriv);

// Market buttons
document.querySelectorAll(".market").forEach(element => {
  element.addEventListener("click", () => selectMarket(element));
});

// Analysis controls
$("startBot")?.addEventListener("click", startAnalysis);
$("stopBot")?.addEventListener("click", stopAnalysis);
$("saveSettings")?.addEventListener("click", saveSettings);

// Strategy changes
$("strategy")?.addEventListener("change", () => {
  if (lastDigit !== null) {
    updateAnalysis(
      "Strategy changed. Waiting for the next market tick."
    );
  }
});

setStatus("Not connected");
updateAnalysis("Waiting for live Deriv Demo connection.");

console.log("Obey Kinchi Trading Bot loaded successfully.");

window.addEventListener("beforeunload", () => {
  if (socket) socket.close();
});

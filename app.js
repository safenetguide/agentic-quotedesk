// QuoteDesk: the MRDX studio rate card, written for people and for their agents.
//
// The page's own buttons and the assistant's website_* tools call the same methods here,
// so the price rules live in one place. A method that refuses input returns
// {ok: false, reason, field?} before changing anything.

/** The studio's rate card. Prices are the studio's published prices. */
const SERVICES = [
  {
    id: "ar-video",
    name: "Arabic video ad",
    length: "15–30 seconds",
    includes: "Script, subtitles and two revision rounds",
    price: 1500,
    currency: "EGP",
  },
  {
    id: "en-video",
    name: "English video ad for a US brand",
    length: "15–30 seconds",
    includes: "Script, English subtitles and two revision rounds",
    price: 149,
    currency: "USD",
  },
];

/** How the studio works. */
const RULES = {
  slotsPerDay: 2,
  rushUnderDays: 4,
  rushPercent: 25,
  minDays: 1,
  windowDays: 14,
  maxQuantity: 10,
  revisionRounds: 2,
  holdHours: 48,
};

const PORTFOLIO = "https://thesafenetguide.com/mrdx-portfolio/";

/** The page object. site.js and site-actions.js reach it through App.page. */
export class QuoteDesk {
  /** The clock the page reads. Tests set it to a fixed day before the page loads. */
  static clock = null;

  constructor() {
    this.version = 0;
    this.quotes = [];
    this.counter = 0;
    this.shown = null;
    this.onChange = null;
  }

  // ---- dates -------------------------------------------------------------------

  /**
   * Write a Date as a local calendar day.
   *
   * :param date: A Date.
   * :return: The day as YYYY-MM-DD.
   */
  static isoDate(date) {
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${date.getFullYear()}-${month}-${day}`;
  }

  /**
   * The visitor's calendar day.
   *
   * :return: Today as YYYY-MM-DD.
   */
  today() {
    return QuoteDesk.isoDate(QuoteDesk.clock ? QuoteDesk.clock() : new Date());
  }

  /**
   * Add days to a calendar day.
   *
   * :param isoDay: A day as YYYY-MM-DD.
   * :param count: How many days to add.
   * :return: The later day as YYYY-MM-DD.
   */
  static addDays(isoDay, count) {
    const [year, month, day] = isoDay.split("-").map(Number);
    const date = new Date(year, month - 1, day + count);
    return QuoteDesk.isoDate(date);
  }

  /**
   * Count the days from one calendar day to another.
   *
   * :param from: The earlier day as YYYY-MM-DD.
   * :param to: The later day as YYYY-MM-DD.
   * :return: The number of days, which is negative when "to" is earlier.
   */
  static daysBetween(from, to) {
    const utc = (isoDay) => {
      const [year, month, day] = isoDay.split("-").map(Number);
      return Date.UTC(year, month - 1, day);
    };
    return Math.round((utc(to) - utc(from)) / 86400000);
  }

  /**
   * Tell whether a value is a real calendar day written as YYYY-MM-DD.
   *
   * :param value: The value to test.
   * :return: True for a real day.
   */
  static isDate(value) {
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
      return false;
    }
    const [year, month, day] = value.split("-").map(Number);
    const date = new Date(Date.UTC(year, month - 1, day));
    return date.getUTCFullYear() === year
      && date.getUTCMonth() === month - 1
      && date.getUTCDate() === day;
  }

  /**
   * Make a quote number that is stable for the visit and easy to read out.
   *
   * :param count: How many quotes this page has issued.
   * :param deliveryDate: The day the work is delivered.
   * :return: A number such as QT-4K7.
   */
  static quoteId(count, deliveryDate) {
    const seed = (count * 733 + Number(deliveryDate.replace(/-/g, ""))) % 46656;
    return `QT-${seed.toString(36).toUpperCase().padStart(3, "0")}`;
  }

  // ---- the studio's rules ------------------------------------------------------

  /**
   * The rate card, the rules and where the work is shown.
   *
   * :return: The rate card as plain data.
   */
  getRateCard() {
    return {
      studio: "MRDX — Al-Murad Advertising Agency",
      portfolio: PORTFOLIO,
      services: SERVICES.map((service) => ({ ...service })),
      rules: {
        slotsPerDay: RULES.slotsPerDay,
        rushUnderDays: RULES.rushUnderDays,
        rushPercent: RULES.rushPercent,
        deliveryWindowDays: RULES.windowDays,
        earliestDeliveryDays: RULES.minDays,
        maxQuantity: RULES.maxQuantity,
        revisionRounds: RULES.revisionRounds,
        holdHours: RULES.holdHours,
      },
    };
  }

  /**
   * How many slots the studio's own calendar already uses on a day.
   *
   * :param date: The delivery day as YYYY-MM-DD.
   * :return: The number of slots already taken.
   */
  bookedSlots(date) {
    const day = Number(date.slice(8, 10));
    const month = Number(date.slice(5, 7));
    return (day + month * 3) % 4 === 0 ? 1 : 0;
  }

  /**
   * How many delivery slots are still free on a day.
   *
   * :param date: The delivery day as YYYY-MM-DD.
   * :return: The number of free slots, never below zero.
   */
  slotsLeft(date) {
    const held = this.quotes.filter((quote) => quote.deliveryDate === date).length;
    return Math.max(0, RULES.slotsPerDay - this.bookedSlots(date) - held);
  }

  /**
   * The days the studio will take work for, with what is free on each.
   *
   * :return: One entry per day, tomorrow first.
   */
  deliveryWindow() {
    const days = [];
    const today = this.today();
    for (let count = RULES.minDays; count <= RULES.windowDays; count += 1) {
      const date = QuoteDesk.addDays(today, count);
      days.push({
        date,
        daysUntilDelivery: count,
        slotsLeft: this.slotsLeft(date),
        rush: count < RULES.rushUnderDays,
      });
    }
    return days;
  }

  // ---- the operations ----------------------------------------------------------

  /**
   * Price a job without changing anything.
   *
   * :param args: serviceId, quantity and deliveryDate.
   * :return: The price breakdown, or {ok: false, reason} when the studio refuses.
   */
  estimate(args) {
    const input = args || {};
    const service = SERVICES.find((entry) => entry.id === input.serviceId);
    if (!service) {
      return { ok: false, reason: `There is no service with id "${input.serviceId}". Read the rate card for the ids.`, field: "serviceId" };
    }
    const quantity = Number(input.quantity);
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > RULES.maxQuantity) {
      return { ok: false, reason: `Quantity must be a whole number from 1 to ${RULES.maxQuantity}.`, field: "quantity" };
    }
    if (!QuoteDesk.isDate(input.deliveryDate)) {
      return { ok: false, reason: "The delivery date must be a real day written as YYYY-MM-DD, such as 2026-12-24.", field: "deliveryDate" };
    }
    const days = QuoteDesk.daysBetween(this.today(), input.deliveryDate);
    if (days < RULES.minDays) {
      return { ok: false, reason: "The earliest delivery day is tomorrow.", field: "deliveryDate" };
    }
    if (days > RULES.windowDays) {
      return { ok: false, reason: `The studio takes delivery days up to ${RULES.windowDays} days ahead.`, field: "deliveryDate" };
    }
    const slotsLeft = this.slotsLeft(input.deliveryDate);
    if (slotsLeft < 1) {
      return { ok: false, reason: `No delivery slot is free on ${input.deliveryDate}. Try another day in the window.`, field: "deliveryDate" };
    }
    const subtotal = service.price * quantity;
    const rush = days < RULES.rushUnderDays;
    const rushAmount = rush ? Math.round((subtotal * RULES.rushPercent) / 100) : 0;
    const total = subtotal + rushAmount;
    const lines = [
      `${service.name} × ${quantity} at ${service.price} ${service.currency}`,
      rush
        ? `Rush delivery in ${days} day${days === 1 ? "" : "s"}: +${RULES.rushPercent}% (${rushAmount} ${service.currency})`
        : `Delivery in ${days} days: no rush fee`,
    ];
    return {
      ok: true,
      serviceId: service.id,
      service: service.name,
      quantity,
      unitPrice: service.price,
      subtotal,
      rush,
      rushPercent: RULES.rushPercent,
      rushAmount,
      total,
      currency: service.currency,
      deliveryDate: input.deliveryDate,
      daysUntilDelivery: days,
      slotsLeft,
      revisionRounds: RULES.revisionRounds,
      lines,
    };
  }

  /**
   * Run every check the quote needs, without issuing it. The confirmation dialog uses
   * this, so it shows the same figures the quote would have.
   *
   * :param args: The quote details plus expectedVersion and agreedTotal.
   * :return: The checked quote, or {ok: false, reason} when the studio refuses.
   */
  checkIssue(args) {
    const input = args || {};
    const estimate = this.estimate(input);
    if (!estimate.ok) {
      return estimate;
    }
    if (input.expectedVersion !== this.version) {
      return { ok: false, reason: "The page changed since it was read. Read the page state again and repeat the same details." };
    }
    const clientName = String(input.clientName || "").trim();
    if (clientName.length < 2 || clientName.length > 80) {
      return { ok: false, reason: "Give the client name, 2 to 80 characters.", field: "clientName" };
    }
    const brief = String(input.brief || "").trim();
    if (brief.length < 5 || brief.length > 600) {
      return { ok: false, reason: "Describe the work in 5 to 600 characters.", field: "brief" };
    }
    const agreedTotal = Number(input.agreedTotal);
    if (!Number.isFinite(agreedTotal)) {
      return { ok: false, reason: "Give the total the visitor agreed to, from the estimate.", field: "agreedTotal" };
    }
    if (Math.abs(agreedTotal - estimate.total) > 0.005) {
      return {
        ok: false,
        reason: `The total is now ${estimate.total} ${estimate.currency}, not ${agreedTotal}. Confirm the new amount with the visitor.`,
        field: "agreedTotal",
      };
    }
    return { ...estimate, ok: true, clientName, brief };
  }

  /**
   * Hold a delivery slot and issue the quote. This cannot be undone on the page: the
   * studio holds the slot for the client.
   *
   * :param args: The quote details plus expectedVersion and agreedTotal.
   * :return: The quote receipt, or {ok: false, reason} when the studio refuses.
   */
  issueQuote(args) {
    const check = this.checkIssue(args);
    if (!check.ok) {
      return check;
    }
    this.counter += 1;
    const quote = {
      quoteId: QuoteDesk.quoteId(this.counter, check.deliveryDate),
      service: check.service,
      quantity: check.quantity,
      deliveryDate: check.deliveryDate,
      rush: check.rush,
      subtotal: check.subtotal,
      rushAmount: check.rushAmount,
      total: check.total,
      currency: check.currency,
      clientName: check.clientName,
      brief: check.brief,
    };
    this.quotes.push(quote);
    this.version += 1;
    if (this.onChange) {
      this.onChange();
    }
    return {
      ok: true,
      ...quote,
      slotsLeft: this.slotsLeft(quote.deliveryDate),
      heldForHours: RULES.holdHours,
      status: `Slot held and quote issued. The studio holds it for ${RULES.holdHours} hours, then releases it.`,
    };
  }

  /**
   * The page's data, for a reader that needs all of it at once.
   *
   * :return: The rate card, the delivery window, the quotes issued in this visit and the
   *   version a write has to match.
   */
  getState() {
    return {
      version: this.version,
      today: this.today(),
      rateCard: this.getRateCard(),
      deliveryWindow: this.deliveryWindow(),
      quotes: this.quotes.map((quote) => ({ ...quote })),
    };
  }

  /**
   * The service ids, so the actions module can offer them as a fixed list.
   *
   * :return: Every service id.
   */
  serviceIds() {
    return SERVICES.map((service) => service.id);
  }

  // ---- the page ----------------------------------------------------------------

  /** Fill the page's sections and connect its own buttons. */
  mount() {
    this.renderRateCard();
    this.renderWindow();
    this.renderQuotes();
    const form = document.querySelector("#quote-form");
    if (form) {
      form.addEventListener("submit", (event) => {
        event.preventDefault();
        this.showPrice();
      });
      document.querySelector("#q-issue")?.addEventListener("click", () => this.issueFromForm());
      for (const id of ["q-service", "q-quantity", "q-date", "q-name", "q-brief"]) {
        document.querySelector(`#${id}`)?.addEventListener("input", () => {
          const button = document.querySelector("#q-issue");
          if (button) {
            button.disabled = true;
          }
        });
      }
    }
    this.onChange = () => {
      this.renderWindow();
      this.renderQuotes();
    };
  }

  /** Draw the rate card table. */
  renderRateCard() {
    const body = document.querySelector("#rate-body");
    if (!body) {
      return;
    }
    body.replaceChildren();
    for (const service of SERVICES) {
      const row = document.createElement("tr");
      const cells = [
        service.name,
        service.length,
        service.includes,
        `${service.price.toLocaleString("en-US")} ${service.currency}`,
      ];
      for (const [index, text] of cells.entries()) {
        const cell = document.createElement(index === 3 ? "td" : "td");
        cell.textContent = text;
        if (index === 3) {
          cell.className = "price";
        }
        row.append(cell);
      }
      body.append(row);
    }
  }

  /** Draw the delivery window. */
  renderWindow() {
    const strip = document.querySelector("#slot-strip");
    if (!strip) {
      return;
    }
    strip.replaceChildren();
    for (const day of this.deliveryWindow()) {
      const card = document.createElement("div");
      card.className = `slot${day.slotsLeft ? "" : " slot-full"}${day.rush ? " slot-rush" : ""}`;
      const date = document.createElement("strong");
      const [, month, dayNumber] = day.date.split("-");
      date.textContent = `${dayNumber}/${month}`;
      const left = document.createElement("span");
      left.textContent = day.slotsLeft
        ? `${day.slotsLeft} slot${day.slotsLeft === 1 ? "" : "s"} left`
        : "Full";
      const rush = document.createElement("em");
      rush.textContent = day.rush ? "rush +25%" : "standard";
      card.append(date, left, rush);
      strip.append(card);
    }
  }

  /** Draw the quotes issued in this visit. */
  renderQuotes() {
    const list = document.querySelector("#quote-list");
    if (!list) {
      return;
    }
    list.replaceChildren();
    const empty = document.querySelector("#quote-empty");
    if (empty) {
      empty.hidden = this.quotes.length > 0;
    }
    for (const quote of this.quotes) {
      const item = document.createElement("li");
      item.className = "quote";
      const title = document.createElement("strong");
      title.textContent = `${quote.quoteId} · ${quote.clientName}`;
      const detail = document.createElement("span");
      detail.textContent = `${quote.service} × ${quote.quantity}, delivered ${quote.deliveryDate}${quote.rush ? " (rush)" : ""}`;
      const total = document.createElement("span");
      total.className = "price";
      total.textContent = `${quote.total.toLocaleString("en-US")} ${quote.currency}`;
      item.append(title, detail, total);
      list.append(item);
    }
  }

  /** Read the page's own form. */
  readForm() {
    return {
      serviceId: document.querySelector("#q-service")?.value,
      quantity: Number(document.querySelector("#q-quantity")?.value),
      deliveryDate: document.querySelector("#q-date")?.value,
      clientName: document.querySelector("#q-name")?.value,
      brief: document.querySelector("#q-brief")?.value,
    };
  }

  /** Price the page's own form and show the breakdown. */
  showPrice() {
    const out = document.querySelector("#estimate-out");
    const issue = document.querySelector("#q-issue");
    const input = this.readForm();
    const estimate = this.estimate(input);
    if (!out) {
      return;
    }
    out.replaceChildren();
    out.hidden = false;
    if (!estimate.ok) {
      const message = document.createElement("p");
      message.className = "refusal";
      message.textContent = estimate.reason;
      out.append(message);
      this.shown = null;
      if (issue) {
        issue.disabled = true;
      }
      return;
    }
    const list = document.createElement("ul");
    for (const line of estimate.lines) {
      const item = document.createElement("li");
      item.textContent = line;
      list.append(item);
    }
    const total = document.createElement("p");
    total.className = "total";
    total.textContent = `Total: ${estimate.total.toLocaleString("en-US")} ${estimate.currency}`;
    const note = document.createElement("p");
    note.className = "note";
    note.textContent = `Two revision rounds are included. ${estimate.slotsLeft} of 2 delivery slots free on ${estimate.deliveryDate}.`;
    out.append(list, total, note);
    this.shown = { input, estimate };
    if (issue) {
      issue.disabled = false;
    }
  }

  /** Issue the quote from the page's own form, after the visitor saw the price. */
  issueFromForm() {
    const out = document.querySelector("#estimate-out");
    const input = this.readForm();
    if (!this.shown) {
      return;
    }
    const same = JSON.stringify(this.shown.input) === JSON.stringify(input);
    const args = { ...input, expectedVersion: this.version, agreedTotal: this.shown.estimate.total };
    const result = same ? this.issueQuote(args) : { ok: false, reason: "The details changed since the price was shown. Show the price again." };
    if (!out) {
      return;
    }
    if (!result.ok) {
      const message = document.createElement("p");
      message.className = "refusal";
      message.textContent = result.reason;
      out.append(message);
      return;
    }
    const done = document.createElement("p");
    done.className = "done";
    done.textContent = `Quote ${result.quoteId} issued for ${result.clientName}: ${result.total.toLocaleString("en-US")} ${result.currency}. ${result.status}`;
    out.append(done);
    this.shown = null;
    const issue = document.querySelector("#q-issue");
    if (issue) {
      issue.disabled = true;
    }
    document.querySelector("#quote-form")?.reset();
  }
}

export const App = { page: new QuoteDesk() };

// Draw the page. Node tests import this file, so they have no document.
if (typeof document !== "undefined") {
  App.page.mount();
}

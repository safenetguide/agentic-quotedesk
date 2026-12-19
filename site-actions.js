// Registers this page's operations with the agent runtime. agent-manifest.json loads this
// module through "actions.module"; only the names in "actions.agentTools" become model
// tools, called website_<name>. The price rules stay in app.js.
import { App } from "./app.js";

/**
 * Describes the studio's operations as actions the agents can call.
 */
class SiteActions {
  /**
   * Register every action with the runtime.
   *
   * :param actions: The runtime registry facade with a register(definition) method.
   */
  static registerActions(actions) {
    actions.register(SiteActions.rateCardAction());
    actions.register(SiteActions.siteStateAction());
    actions.register(SiteActions.estimateAction());
    actions.register(SiteActions.issueAction());
  }

  /**
   * Describe the read action for the studio's services and rules.
   *
   * :return: The action definition.
   */
  static rateCardAction() {
    return {
      name: "get_rate_card",
      description: "Read the studio's services with their unit prices and currencies, and its rules: two delivery slots a day, rush fee under four days, delivery up to fourteen days ahead, two revision rounds included, quotes held forty-eight hours. Call it before answering any question about what the studio does or what it charges.",
      effect: "read",
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: SiteActions.rateCard,
    };
  }

  /**
   * Read the services and rules from the page.
   *
   * :return: The rate card.
   */
  static rateCard() {
    return App.page.getRateCard();
  }

  /**
   * Describe the read action for the page's current state.
   *
   * :return: The action definition.
   */
  static siteStateAction() {
    return {
      name: "get_site_state",
      description: "Read today's date, every delivery day the studio will take work for with the free slots left on each, the quotes already issued in this visit, and the page version. Call it before quoting a delivery day, and again in each turn that needs the version: the visitor can change the page too.",
      effect: "read",
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: SiteActions.siteState,
    };
  }

  /**
   * Read the page's state.
   *
   * :return: The page state.
   */
  static siteState() {
    return App.page.getState();
  }

  /**
   * Describe the read-only price calculation.
   *
   * :return: The action definition.
   */
  static estimateAction() {
    return {
      name: "estimate_quote",
      description: "Price a job and change nothing. Give a service id from website_get_rate_card, how many videos, and the delivery day as YYYY-MM-DD from website_get_site_state. Returns the line items, any rush fee, the total in the service's currency and the free slots left that day, or ok false with the studio's reason. Call it before telling the visitor any price, and use its total as agreedTotal for website_issue_quote.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["serviceId", "quantity", "deliveryDate"],
        properties: {
          serviceId: {
            type: "string",
            enum: App.page.serviceIds(),
            description: "Service id from website_get_rate_card.",
          },
          quantity: {
            type: "integer",
            minimum: 1,
            maximum: 10,
            description: "How many videos.",
          },
          deliveryDate: {
            type: "string",
            description: "The day the work is delivered, as YYYY-MM-DD, from the delivery window in website_get_site_state.",
          },
        },
      },
      execute: SiteActions.estimate,
    };
  }

  /**
   * Price a job through the page's own rules.
   *
   * :param args: The validated arguments.
   * :return: The price breakdown, or the studio's refusal.
   */
  static estimate(args) {
    return App.page.estimate(args);
  }

  /**
   * Describe the irreversible action: hold a slot and issue the quote.
   *
   * :return: The action definition.
   */
  static issueAction() {
    return {
      name: "issue_quote",
      description: "Hold one delivery slot for the client and issue the quote, which cannot be undone on the page. First call website_estimate_quote in this same turn and wait for its result, then pass its total as agreedTotal. Ask the visitor for the client name and a short brief before calling. The browser asks the visitor to confirm. The site refuses a stale expectedVersion or a total that changed. Returns the quote number, the total and how long the slot is held.",
      effect: "irreversible",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["serviceId", "quantity", "deliveryDate", "clientName", "brief", "agreedTotal", "expectedVersion"],
        properties: {
          serviceId: {
            type: "string",
            enum: App.page.serviceIds(),
            description: "Service id from website_get_rate_card.",
          },
          quantity: {
            type: "integer",
            minimum: 1,
            maximum: 10,
            description: "How many videos.",
          },
          deliveryDate: {
            type: "string",
            description: "The delivery day as YYYY-MM-DD, the one the visitor agreed to.",
          },
          clientName: {
            type: "string",
            minLength: 2,
            maxLength: 80,
            description: "The client or brand name the visitor gave, 2 to 80 characters.",
          },
          brief: {
            type: "string",
            minLength: 5,
            maxLength: 600,
            description: "What the videos are for, in the visitor's words, 5 to 600 characters.",
          },
          agreedTotal: {
            type: "number",
            description: "The total from website_estimate_quote in this turn, which the visitor agreed to.",
          },
          expectedVersion: {
            type: "integer",
            minimum: 0,
            description: "The version from website_get_site_state in this turn.",
          },
        },
      },
      execute: SiteActions.issue,
    };
  }

  /**
   * Issue the quote through the page's own function.
   *
   * :param args: The validated, visitor-confirmed arguments.
   * :return: The quote receipt, or the studio's refusal.
   */
  static issue(args) {
    return App.page.issueQuote(args);
  }
}

export const registerActions = SiteActions.registerActions;

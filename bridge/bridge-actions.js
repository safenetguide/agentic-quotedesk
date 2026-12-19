// The actions QuoteDesk shares with other agent sites, through its action bridge.
// The build names this file in bridge/agent-manifest.json. When another site's assistant
// calls this one, the bridge loads this file in a hidden frame on this site's origin,
// which has no page.
//
// All three are reads that return only what the public page already shows: the rate card,
// the free delivery days and a price. Nothing personal, and no slot is held from a partner
// site: a visitor who wants the slot held comes to this page and confirms it here.
import { QuoteDesk } from "../app.js";

/**
 * Shares this site's reads with any agent site that calls its network.
 */
class BridgeActions {
  /**
   * The sites allowed to call these reads. The three reads below return only what the
   * public page shows, so they use EVERY_SITE.
   */
  static CALLERS = ["*"];

  /** Every site on the web, for a read that returns only what the public page shows. */
  static EVERY_SITE = ["*"];

  /**
   * Register the shared reads.
   *
   * :param actions: The runtime registry facade with a register(definition) method.
   */
  static registerActions(actions) {
    actions.register(BridgeActions.rateCardAction());
    actions.register(BridgeActions.siteStateAction());
    actions.register(BridgeActions.estimateAction());
  }

  /**
   * A fresh store, as a fresh page would have. The frame has no page, so it has no quotes.
   *
   * :return: A QuoteDesk store.
   */
  static store() {
    return new QuoteDesk();
  }

  /**
   * Share the rate card.
   *
   * :return: The action definition.
   */
  static rateCardAction() {
    return {
      name: "get_rate_card",
      description: "Read the studio's services with their unit prices and currencies, and its rules: two delivery slots a day, rush fee under four days, delivery up to fourteen days ahead, two revision rounds included, quotes held forty-eight hours. Changes nothing.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: () => BridgeActions.store().getRateCard(),
    };
  }

  /**
   * Share the delivery window and today's date.
   *
   * :return: The action definition.
   */
  static siteStateAction() {
    return {
      name: "get_site_state",
      description: "Read today's date and every delivery day the studio will take work for, with the free slots left on each. This is the public page's calendar, so quotes held on the page in a visitor's browser are not counted. Changes nothing.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: () => BridgeActions.store().getState(),
    };
  }

  /**
   * Share the price calculation, so a partner's assistant can quote a real figure.
   *
   * :return: The action definition.
   */
  static estimateAction() {
    return {
      name: "estimate_quote",
      description: "Price a video-ad job from the studio's own rules and change nothing. Give a service id from get_rate_card, how many videos, and the delivery day as YYYY-MM-DD from get_site_state. Returns the line items, any rush fee and the total in the service's currency, or ok false with the studio's reason. Holding a slot happens on this studio's own page, not from here.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["serviceId", "quantity", "deliveryDate"],
        properties: {
          serviceId: {
            type: "string",
            enum: ["ar-video", "en-video"],
            description: "Service id from get_rate_card.",
          },
          quantity: {
            type: "integer",
            minimum: 1,
            maximum: 10,
            description: "How many videos.",
          },
          deliveryDate: {
            type: "string",
            description: "The delivery day as YYYY-MM-DD, from the delivery window in get_site_state.",
          },
        },
      },
      execute: (args) => BridgeActions.store().estimate(args),
    };
  }
}

export const registerActions = BridgeActions.registerActions;

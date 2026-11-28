/**
 * The House Radio's class and its hard rule (#782, Austin 2026-11-28): it is never sold, auctioned,
 * mailed, given, traded or dropped. Kept apart from js/house-radio.js so every trade path (vendor,
 * auctions, mail, gifts, the trade window, ground drops, furniture for sale) can ask it without
 * loading the radio's music rules. js/house-radio.js re-exports both.
 */
export const HOUSE_RADIO_CLASS = 'furniture_house_radio';
export const HOUSE_RADIO_NO_TRADE = 'Your House Radio stays with your house.';

/** The words for a refusal when `classTsid` is the House Radio, else ''. */
export function houseRadioRefusal(classTsid) {
  return String(classTsid || '') === HOUSE_RADIO_CLASS ? HOUSE_RADIO_NO_TRADE : '';
}

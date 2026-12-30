/**
 * I1253: the street name at the top opens the Map (js/ui/topbar.js installLocationLink, ticket 60). Before it does, it
 * asks with this event on the document, detail { name: the element, from: the click or key }. Where the name names a
 * player (a visited home with no Butler, features/neighbours-mp-feature.js), that feature prevents it and opens their
 * menu; it changes the name's data-tip while it does.
 */
export const LOCATION_NAME_EVENT = 'groddle:location-name';

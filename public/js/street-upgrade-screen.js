/**
 * "Street Upgrade!" (StreetUpgradeView.as): the screen everyone on a street saw when a project
 * there finished and the street was upgraded. The server moved each player on the street with
 * change_type 'upgrade' (locations/inc_upgrades.js upgrades_apply_template 133,
 * upgrades_move_players 729-739; players/player.js reloadGeometry 753-754), and the client showed
 * this screen as the street reloaded (NetController.as 1517-1519, 1684-1686): the upgrade badge
 * (TSEngineAssets upgrade_badge.png, thin slow rays), "Street Upgrade!", the street's name and
 * "Fantastic!" (StreetUpgradeView.as 64-120). Its colour: street_upgrade_bg 0xaaa78e at .9 (39-40).
 *
 * The screen is one of the award screens here (js/screen-fx.js showAwardScreen, screen
 * 'streetUpgrade'), so it waits in the same queue and closes the same way.
 */

/** The upgrade badge the loading card already shows (upgrade_badge.png, 107x107). */
export const STREET_UPGRADE_BADGE = 'assets/sprites/loading/upgrade_badge.webp';

/** StreetUpgradeView.as 117-120, the street's name filled in (worldModel.location.label). */
export function streetUpgradeText(label) {
  const name = String(label || '').trim() || 'this street';
  return (
    `This street, ${name}, was just upgraded thanks to lovely people like you who contributed to a project here.\n\n` +
    'Give us a second to reload the street and then stroll about and peruse the improvements!'
  );
}

/** The award payload for the screen (engine.award). */
export function streetUpgradePayload(label) {
  return {
    kind: 'street_upgrade',
    screen: 'streetUpgrade',
    title: 'Street Upgrade!',
    body: streetUpgradeText(label),
    iconUrl: STREET_UPGRADE_BADGE,
    // StreetUpgradeView plays nothing; the reload starts the street's music (player.js reloadGeometry 2325-2328).
    sound: null,
  };
}

/**
 * Whether a street reload is the upgrade's (the screen shows): the street you stand on was built
 * with one upgrade, or none, and the world now knows another. `was` null means the street was built
 * before the world's projects were known (a late answer online): that rebuild is quiet, no screen.
 */
export function upgradeChangedHere(was, now) {
  if (now == null || was == null) return false;
  return was !== now && now !== '';
}

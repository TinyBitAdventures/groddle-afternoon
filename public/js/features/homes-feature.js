/**
 * Homes as a feature module (see js/feature-host.js): the house interior with
 * furniture, decorate mode and swatches; the home street with Cultivate mode,
 * yard expansion and the scenery around the house.
 *
 * Rules live in js/home-decor.js (furniture, swatches, interior expansion) and
 * js/home-cultivation.js (cultivation costs, placement, wear, yard expansion);
 * the source data in js/homes-catalog.js (build-homes.mjs). Ownership, travel
 * and mail stay in js/homes.js / js/mailbox.js and game.js.
 *
 * game.js asks this feature for the home scene through the `homeScene` query
 * (renderHomeScene): the scene supplies the background (parallax street or the
 * room shell), the world width, where the avatar arrives, the mailbox / door /
 * signpost (its Back to Ur arm) targets, and `enter()` spawns furniture or cultivations.
 *
 * Cultivations reuse the public-street systems through the engine:
 * gardens via engine.spawnGarden, rocks via engine.spawnMineRock (their state in
 * the street's own world slot), and Peat Bogs, Dirt Piles, Jellisac Mounds,
 * Barnacle Pods and Firefly Hives through the resource-nodes feature, fed this
 * street's cultivated population and exact placement points.
 *
 * Art: recovered CC0 furniture frames (assets/sprites/furniture), the CC0
 * Groddle / Firebog / Uralia decos for the street, and the house shell from
 * Tiny Speck's home_wallpaper.swf / home_groddle.swf / home_tower.swf pieces
 * (js/home-wallpaper.js, tools/home-wallpaper/build.py). Swatches are stamped
 * like the client's HandOfDecorator: pick one, click a wall segment's middle
 * (that segment), elsewhere on the wall (the room), the floor or the ceiling.
 *
 * The back yard (register G135): the house interior is a "house-right"
 * location (inc_homes.js homes_rebuild_rooms 472-541), so the scene puts the
 * yard left of the house: world x 0 .. the yard's width is the yard, the room
 * (furniture and swatches in room x) starts there. The ground floor's left end
 * is open (homes_get_floor_config 446, homes_rebuild_floor 'left-open'): a
 * ramp runs from the yard ground (the frame bottom, 60 px under the floor) up
 * into the house, under the frame_open post. Cultivate works there on the
 * back yard's own state (js/home-cultivation.js yard 'back'), with its own
 * world slots (rocks, nodes, plots on RH_HOME_INT); Expand grows it leftwards
 * (the house moves right, and so do the stacks dropped indoors); Change Style
 * picks the yard's look (js/home-styles.js yard styles). QA:
 *     ?autostart=1&fresh=1&homedemo=interior&homeyarddemo=cultivate (a lived-in
 *     back yard, Cultivate open; &homeautoplay=1 cultivates, expands and
 *     removes; =max buys every expansion left for Landgrabber)
 *     &homeyardstyle=<GSJS interior key> sets the yard style once, free.
 *
 * Floors (register G153, js/home-floors.js): a Door (furniture_door.js) set
 * down on the top floor opens Build a New Floor (job_proto_door priced for the
 * house as quest.js onJobStart priced it: Wall Segments, Urth Blocks, Girders
 * and Construction Tool work by its width, #766; through projectApi); finishing it adds a floor (homes_add_floor_at) with a
 * Door down at the same x, up to three floors. Each floor is its own room
 * (as the Tower's are) and the Doors are the way between; Expand and
 * Un-expand work on every floor at once. A placed Door is never picked up but
 * slides along its own floor at its own y, and the Door on the other floor
 * then leads to where it stands (#634, main.js doFurnitureMove 7051-7106). QA:
 *     ?autostart=1&fresh=1&resetgame=1&questoffer=off&homedemo=interior&homefloordemo=door
 *     (a Door in storage, the next floor's materials and a Construction Tool, Decorate open; =build places it and
 *     fills the project, =up also goes upstairs). Canvas: homeFloor,
 *     homeFloors, homeDoorPending, homeDoorLast.
 *
 * Worn-out cultivations become their proto in place (items/include/cultivation.js
 * replaceWithDepleted): the CC0 `depleted` frame of the proto SWF
 * (js/home-proto-art.js) with Restore, which runs the proto's job_cult_*
 * project through features/street-jobs-feature.js projectApi; finishing it
 * puts a fresh item back with a longer lifespan (quest.js doJobEffects type 5).
 *
 * QA: ?autostart=1&fresh=1&homedemo=decorate (furnished room, Decorate open)
 *     ?autostart=1&fresh=1&homedemo=cultivate (lived-in yard, Cultivate open)
 *     add &homeautoplay=1 to run the scripted place / move / flip / swatch /
 *     pick up (decorate) or cultivate / expand / remove (cultivate) loop.
 *     &homefurniture=furniture_rug,furniture_painting puts those in furniture storage
 *     (shared with Tower floors: &homedemo=home&towerdemo=inside, then Decorate).
 * Wine of the Dead (js/wine-pour.js, items/wine_of_the_dead.js): its pack verb
 * "pour" works on your home street, on the nearest cultivated item within
 * 200 px (wears it out 3 s later; a Patch's tree goes with its Patch) or a
 * proto whose project has started (the project is canceled, the unbuilt
 * Tower's too). The Cultivate sidebar's Pour button and the proto's verb ask
 * the same "Please Confirm!". After Yes the avatar walks to 100 px short of the
 * item, facing it, while the bottle's tool_animation pours on it for 3 s
 * (wine_of_the_dead.js modal_callback). Dragging the bottle from the pack onto
 * a cultivated item or a running proto asks the same (patch.js / trant / proto
 * remove: drop tip "Pour Wine of the Dead on <item>"). QA:
 * &homedemo=cultivate&wotddemo=3 (&wotdtarget=patch stands you by the yard's
 * Patch; &wotdtree=trant_bean first grows a Bean Tree on it).
 * Your furniture outside Decorate (register G369): HandOfDecorator.as locDragStartHandler 551-558
 * starts a piece's drag whenever the location is yours (can_decorate, WorldModel.as 59), and the
 * upgrade and change style verbs (items/furniture_*.js verbs.upgrade, disable_proximity) open
 * startFurnitureUpgrade 456-513 with no decorator mode. A press on a piece only becomes a drag past
 * DRAG_DIST (a finger held still first, as the pack's stacks: player report 37), so a click still
 * does what it did, and the same doors' and sale checks apply. A right-click (a long press on a
 * phone) opens the piece's style, or adds it to the piece's own menu. Decorate stays for placing
 * new things and for putting a piece away. Canvas: homeDrag, homeDropLast, homeHover, contextMenu
 * home-piece:<id>.
 * Canvas data: homeDecorPlaced, homeDecorStorage, homeDecorWall/Walls/Floor/Ceiling, homeStamping,
 * homeDecorSegments, homeMode, homeCultivations, homeYard, homeAutoplay,
 * homeProtos, homeRestore, homeLifespan, homePour (confirm|pouring|depleted|canceled:<id>),
 * homePourFx (tool_animation|-tool_animation:<x>,<y> while it plays, then done), homePourDrag
 * (none|dragging|over:<id>),
 * homeBackCultivations, homeBackYard (back-yard expansions bought), homeBackYardWidth,
 * homeHouseX (the house's left end in interior world x), homeYardStyle, homeYardShown.
 *     &cultwear=N  every cultivation wears out after N uses (x its lifespan multiplier)
 *     &homeautoplay=restore (with homedemo=cultivate): wears the Metal Rock out,
 *       then seeds and runs its Restore project to the restored rock
 *       (=restorehold stops on the proto, =restoreaward on the award)
 */

import { noteCurrants } from '../currants-note.js?v=413baa0a';
import { packPickupFull } from '../pickup-room.js?v=6b1eee28';
import { itemName as nameOfItem } from '../item-names.js?v=02574403';
import { addItem, countItem, ensureItem, ITEM_CATALOG, removeItem } from '../inventory.js?v=f2b875a0';
import { cleanStackBand, cleanStackRotation, likeStackAt, mergeDroppedStacks, nextStackRotation, pickupCountTitle, stackRotationLabel } from '../world-items.js?v=716605dd';
import { censusShort, stackCensus, wholeStacks } from '../whole-stack.js?v=021af262';
import { groundKey, groundStacks, ownGroundRows, ownGroundState, pruneOwnGround, sharedGroundStacks } from '../ground-stacks.js?v=22792362';
import { hasFloorLineAt, nearestSurfaceY, restingStackYAt, settleStackY, STACK_SINK_PX, underFloorRestY } from '../walk-surface.js?v=a5f17b4c';
import { floatsWhereDropped } from '../item-floats-data.js?v=9e0726de';
import { keepsOwnStack } from '../tools.js?v=0ee68ad3';
import { boxLoses, leavingStack, ownCopiesBack } from '../box-copies.js?v=1ba21907';
import { PHONE_HOME_MIN_VIEW_W } from '../location-view.js?v=af996520';
import { createCountChooser } from '../ui/count-chooser.js?v=2c09f704';
import { createTilePainter } from '../ui/style-tile-paint.js?v=d0e1312b';
import { isBagClass } from '../pack-slots.js?v=45e094a9';
import { registerDropTarget } from '../drop-targets.js?v=1d3855c2';
import { showWorldDropTip } from './world-drop-feature.js?v=e4aebf23';
import { DRAG_TAKE_SOON_MS, draggedCount, draggedStack, markDragged, takeDragged } from '../drag-stack.js?v=29f714a0';
import { createCombobox } from '../combobox.js?v=80c338a7';
import {
  CULTIVATION_CLASSES,
  FURNITURE_CATALOG,
  FURNITURE_STORE,
} from '../homes-catalog.js?v=4c14cf75';
import {
  INTERIOR,
  APT_ELECTRICAL_WORK_COST,
  PLAT_DEPTH,
  PLAT_UNDER_ALLOWANCE,
  SCREEN_ANGLE_SCALE_X,
  SCREEN_ANGLE_SKEW_Y,
  angleFurniture,
  arrangeStarterRoom,
  buyApartmentElectricalWork,
  canFlipPiece,
  canForegroundFurniture,
  clearBogApartmentFields,
  cleanScreenAngle,
  createHomeDecorState,
  displayDeposit,
  displayQuestReward,
  displayRefusal,
  displayWithdraw,
  DISPLAY_TEXT,
  expandInterior,
  flipFurniture,
  floorBandOfY,
  floorBandSlots,
  furnishDemoRoom,
  floorRestY,
  fitBogApartmentFurniture,
  fitYardPieces,
  furnitureBarriers,
  furnitureDepthFront,
  hasDynamicFurnitureDepth,
  furnitureDef,
  furnitureDrawsInFront,
  furniturePlatforms,
  furnitureScale,
  furnitureSize,
  grantStarterKit,
  interiorWidth,
  isFloorBandStack,
  isFloorDepthBag,
  isFunctionalDecor,
  isFurnitureBarrier,
  isFurnitureLine,
  isRoomDividerScreen,
  listPlaceable,
  listTextures,
  textureCategory,
  moveFurniture,
  normalizeHomeDecorState,
  pickUpFurniture,
  pieceArt,
  pieceScale,
  placeFurniture,
  placedItem,
  placementRoom,
  quoteInteriorExpansion,
  quoteInteriorUnexpand,
  renderOrder,
  screenAngleLabel,
  SEGMENT_W,
  restackFurniture,
  reseatRiders,
  riders,
  setHomeTexture,
  setBogPodTexture,
  setBogTextureEverywhere,
  setQuietDecor,
  holdsSmallDeco,
  smallDecoBase,
  snapPlacement,
  settleStacks,
  switchRoundCorner,
  syncSwitchSides,
  WALL_FOOT_Y,
  shelfClipAt,
  stackSurfaceAt,
  stackTopDrop,
  dropSurfaceAt,
  setHomeFrameStyle,
  setBogApartmentLayout,
  setBogExit,
  moveBogFixture,
  carryBogShelves,
  resetBogFixtures,
  bogDoorBlocker,
  BOG_STOCK_FIXTURES,
  surfaceHeight,
  textureConfig,
  toggleApartmentBareBulb,
  toggleBogPodLights,
  toggleBogStockFixture,
  toggleForegroundFurniture,
  toggleSnapFrameOrientation,
  unexpandInterior,
  UNEXPAND_TEXT,
} from '../home-decor.js?v=220b8ed3';
import { isTrophyDecor, placedTrophies, moveTrophiesToStorage, trophyHoldings } from '../home-trophies.js?v=32b2753f';
import { CASE_DROP_RISE, CASE_DROP_TEXT, OLD_STORAGE_TEXT, caseDropBox, caseDropPlan, caseDropRise, casePut, caseTakes, caseTrophySpot, grantFurnishings, isTrophyCaseClass, trophyCaseAtDrop } from '../old-house-storage.js?v=d6c7b2bf';
import { storedGoods, takeStored } from '../home-decor.js?v=220b8ed3';
import { MADE_CASE, caseCapRefusal } from '../trophy-case-styles.js?v=e411193a';
import { REFRIGERATOR_CLASS, REFRIGERATOR_ITEM } from '../refrigerator.js?v=80989f10';
import { FALL_ARRIVE_ABOVE, FALL_CHAIN_MAX_MS, FALL_MAX_MS, cutFloorLines, FALL_THROUGH, chainFallCheck, fallCheck, fallCut, fallDone, floorHoles, holeUnder, landingX } from '../home-floor-holes.js?v=8091c12f';
import { applyBonusUpgrade, applyUpgrade, bonusUpgradeLine, currantsText, hasUpgrades, listUpgrades, pieceLabel, rollBonusUpgrade, upgradeRow, upgradeVerb, UPGRADE_TEXT } from '../furniture-upgrades.js?v=7e3ea12d';
import { LONG_PRESS_MS, LONG_PRESS_SLOP, ECHO_MS, createContextMenu } from '../ui/context-menu.js?v=5de18621';
import { DOCK_GAP, DOCK_W, chooseUpgrade, closeUpgradePicker, openUpgradePicker, placeUpgradePicker, saveUpgrade, upgradePickerOpen, upgradePickerState } from '../furniture-upgrade-picker.js?v=da202962';
import {
  BUILDER_TEXT,
  DRAG_DIST,
  EDGE_DELAY_MS,
  PAN_SPEED,
  clampRoomX,
  createHomeBuilder,
  cultChooseText,
  decorLook,
  edgePan,
  filterSwatches,
  filterTiles,
  panDirection,
  panKey,
  placeCostText,
  swatchFilters,
  trayFilters,
} from '../ui/home-builder.js?v=51e69495';
import { RECIPE_CATALOG } from '../making.js?v=e007760f';
import { plotGivenBack } from '../garden.js?v=cea5e99e';
import {
  BALCONY_BED,
  BALCONY_TEXT,
  BOG_CELLAR_BED,
  bogCellarGarden,
  balconySpotAt,
  balconySpotDepth,
  balconySpotY,
  freeBalconySpots,
  createBackYardState,
  createBalconyState,
  createBogCellarState,
  createTreeYardState,
  isBogCellar,
  isTreeYard,
  treeYardGarden,
  isBalcony,
  fixtureObstacles,
  fixtureRx,
  isBackYard,
  nearestFreeRx,
  addWear,
  createCultivationState,
  depleteCultivation,
  lifespanMultiplier,
  liveItems,
  restoreCultivation,
  restoreJobId,
  restoreRewardMultiplier,
  usesLeft,
  cultivate,
  cultivateDemoYard,
  cultivationChoices,
  cultivationDef,
  cultivationSpans,
  dispatcherRx,
  expandYard,
  footprint,
  groundFixtures,
  hiveFireflySpots,
  homeStreetLayout,
  lifespanLeft,
  normalizeCultivationState,
  nudgeCultivation,
  placementCheck,
  putAwayDispatcher,
  putAwayRadio,
  putOutDispatcher,
  putOutRadio,
  quoteYardExpansion,
  radioState,
  setRadioState,
  removeCultivation,
  removeDropTable,
  towerItem,
} from '../home-cultivation.js?v=9d50f009';
import { PROTO_DEPLETED_ART } from '../home-proto-art.js?v=aece4221';
// Ours (Austin 2026-12-12, simplified Nudgery plan): undo, redo and the readout for everyone; the grid,
// guides, nudging and swapping with Nudgery II (js/home-arrange.js, js/nudgery.js, js/home-arrange-ui.js).
import {
  ARRANGE_TEXT,
  CULTIVATION_FIELDS,
  FURNITURE_FIELDS,
  GRID_LABELS,
  STACK_FIELDS,
  alignGuide,
  applySnapshot,
  arrangeStorage,
  createArrangeHistory,
  cultivationGuide,
  cultivationReadout,
  cultivationUnder,
  diffSnapshots,
  furnitureReadout,
  furnitureSwapRefusal,
  gridFurnitureSpot,
  gridStep,
  loadArrangePrefs,
  nextGridSize,
  nudgeDistance,
  nudgeFurniture,
  pieceBox,
  saveArrangePrefs,
  snapToGrid,
  snapshotRows,
  swapCultivations,
  swapFurniture,
  swapTargetAt,
  toggleGrid,
} from '../home-arrange.js?v=07d5bbbf';
import { exposeQA, qaHandlesAllowed } from '../qa-gate.js?v=49b01be4';
// Make It Yours (ours: Austin 2026-12-19, Explainer dec-19-quests-for-finished-features call 3): its steps.
import { MAKE_IT_YOURS_EVENTS, makeItYoursStep } from '../make-it-yours-quest.js?v=88ef7cd2';
import { FINE_TOUCH_TEACHES, STEWARD_TEACHES, hasFineTouch, hasSteward } from '../nudgery.js?v=50f81283';
// Ours (Austin 2026-12-12, simplified Nudgery plan): Nudgery III, Steward's tools in Decorate (js/home-steward.js).
import {
  LAYOUT_SLOTS,
  STEWARD_TOOLS_TEXT,
  TILT_MAX,
  boxSelect,
  canTilt,
  fitGroupDelta,
  groupLeaders,
  groupMovesUpDown,
  lineUp,
  lineUpColumn,
  moveGroup,
  normalizeLayouts,
  pickable,
  saveLayout,
  spaceColumn,
  spaceEvenly,
  tiltFurniture,
  togglePick,
  useLayout,
} from '../home-steward.js?v=06a9ee1c';
import { drawArrangeGrid, drawArrangeGuides, nudgePad, isTouchUi } from '../home-arrange-ui.js?v=8d82e666';
// #1538 (ours): Icons and Garden Gnomes arrange with Nudgery II and III as pieces do.
import { THINGS_TEXT, dropThingsBy, fitThingsDelta, lineUpThings, slideThings, spaceThingsEvenly, thingGuideBox, thingsInBox } from '../home-things-arrange.js?v=9736be62';
import { DISPATCHER_HALF, DISPATCHER_TEXT, MOVABLE_FIXTURES, MOVABLE_FIXTURE_IDS, dispatcherAway, fixtureFits, fixtureText, radioOut, savedFixtureRx, signpostX } from '../home-street-fixtures.js?v=db14c1f3';
import { RADIO_TEXT, radioOwned } from '../vine-radio.js?v=73986513';
import { SNAP_FRAME_CLASS, SNAP_FRAME_OFFER, SNAP_FRAME_TEXT, fitLayout, frameFit, frameOrientation, framedSnapId, refreshFramedHolder, snapFrameGeometry } from '../snap-frame.js?v=c0ad0a82';
import { PAINTING_OFFER } from '../furniture-painting.js?v=7fcee232';
import { KEEPSAKE_CLASS, KEEPSAKE_ICON, KEEPSAKE_ITEM, KEEPSAKE_TEXT, STRING_CLASS, STRING_ITEM } from '../glitchmas-keepsake.js?v=d540a171';
import { HALL_FURNITURE_CLASSES, LIBRARY_FURNITURE_CLASSES, hallFurnitureItem } from '../group-hall-furniture.js?v=efc6c979';
import { HALL_SIDE_WALL, hallEndDoorAt, hallEndWalls, hallSwatchUrl, isHallPiece, lookPiecePrefix } from '../group-hall-style.js?v=d0fdbcb9';
import { HOUSE_RADIO_CLASS, HOUSE_RADIO_ICON, HOUSE_RADIO_PRICE, HOUSE_RADIO_TEXT, houseRadioBuyCheck, houseRadioCount, houseRadioPlaceRefusal, houseRadioPlaced, normalizeHouseRadio, SAME_AS_STREET as HOUSE_RADIO_SAME } from '../house-radio.js?v=4c6863fa';
import { WHERE_PICK } from '../play-where.js?v=c711f8d4';
import { displayTopOf, itemstackOverlayPoint, overlayAlpha, overlayLifeMs, playPoofIn, trackOverlay } from '../overlay-art.js?v=e9563822';
import { createSheetLoader, pixiSpeed } from '../sprite-sheets.js?v=c04c67dd';
import { createMailboxSprite, homeMailboxClip } from '../mailbox-art.js?v=4544b4ef';
import { fadeInNewNear } from '../poof-fade.js?v=0294b2c4';
import { projectApi } from './street-jobs-feature.js?v=5ea6b3ac';
import { TOWER_CHASSIS, TOWER_CONFIG, TOWER_DOOR_DX, TOWER_GEO, TOWER_PROTO, normalizeTowerState, TOWER_FLOOR_DIALOG, towerFloorView } from '../home-tower.js?v=05a12416';
import { ROOF_FALL, ROOF_HATCH, ROOF_HATCH_TEXT, houseHasRoofWalk, houseHatchX, offUpperRoof, roofHatchExit, roofHatchUrl, towerRoofEntryX, houseHatchLeadsInside, interiorRoofExit } from '../roof-hatch.js?v=ccee86c9';
import { drawRoofHatch, drawTowerBench, drawTowerElevator, drawTowerExit, drawTowerHatch, towerApi, visitorTowerView } from './home-tower-feature.js?v=6b744f7e';
import { pieceUrl, roomPieces, surfaceAt, swatchPiece, wallTargetAt, HOUSE_ROOF_INSET } from '../home-wallpaper.js?v=060cf920';
import { renderHomeLocation } from '../home-shot-render.js?v=e3baeb1e';
import { maxTextureSizeOf, sharpDeco, wantsHiresDecos } from '../deco-hires.js?v=29d697b6';
import { roofTopStyle } from '../house-roof-top.js?v=f4dee98d';
import { applyCarry, carryStacks, sameLine } from '../house-carry.js?v=599e55c7';
import { SHARP_DECOS } from '../deco-sharp-list.js?v=c77e5876';
import { resourceNodeStill, resourceNodesFeature } from './resource-nodes-feature.js?v=1d80e8ca';
import { patchesFeature, plotStill } from './patches-feature.js?v=fe0d0c38';
import { BAND_Z, depthZ } from '../item-bands.js?v=ef8603a4';
import { GROWN_TREE_LABELS, createPlot, growTree, normalizePlot, plotLabel } from '../patches.js?v=78225675';
import { WOTD_DEPLETE_MS, WOTD_TEXT, nearestPourTarget, pourButton, pourConditions, pourConfirmText } from '../wine-pour.js?v=6daa23a7';
import { WOTD_TOOL, pourApproach, pourDropTip } from '../wine-pour-fx.js?v=364e22d2';
import { XP_FOR_LEVEL } from '../progression.js?v=03407362';
import {
  STREET_STYLE_BY_KEY,
  STYLE_TEXT,
  YARD_STYLE_BY_KEY,
  YARD_STYLE_TEXT,
  changeForLabel,
  confirmText,
  normalizeOwnedStyles,
  streetLook,
  streetStyleFor,
  styleChoices,
  switchStreetStyle,
  switchYardStyle,
  yardLook,
  yardStyleChoices,
  yardStyleFor,
} from '../home-styles.js?v=7a8a172f';
import { frameTexture, isLoaded, onLoaded, sourceFromUrl, textureFromUrl, verifyTextureSize, whenLoaded } from '../textures.js?v=fd83a729';
import { rimSolidParts } from '../rim-hard.js?v=71380c5f';
import { attachLitFrame, hasLitFrame, setLampLit } from '../lamp-lit.js?v=d926d844';
import { markHomeLight } from '../home-night.js?v=73bec679';
import { LIGHT_TEXT, bulbLevel, bulbSetting, canUnderLight, dimmedArtAlpha, hasUnderLight, isLampFurniture, lightPickerRows, lightStep, lightStepRows, mayTendLights, onlyThisLight, ownLightOf, pickedLevel, pieceLightLevel, setPieceLight, setRoomLights, setUnderLight, togglePieceLight } from '../home-lights.js?v=8134734e';
import { crestGiant, crestLock } from '../giant-crests.js?v=44e64bde';
import { drawImbued, slantCrest } from '../giant-crest-view.js?v=e23218ec';
import { LIGHT_SWITCH_CLASS, LIGHT_SWITCH_ITEM, LIGHT_SWITCH_TEXT, canWire, flipSwitch, isLightSwitch, setSwitchPlate, shownPlateOf, switchFacesRight, switchIsOn, switchPlateOf, switchWorks, toggleWire, wiredLights } from '../home-light-switch.js?v=79cd0bdf';
import { FIREPLACE_TEXT, fireVerb, fireplaceGlowLevel, fireplaceLit, isFireplace, setFireplaceLit } from '../home-fireplace.js?v=d9ea6272';
import { YARD_FIXED_CLASSES, YARD_MAX_PIECES, YARD_PIECE_TEXT, canStyleOutdoors, goesOutdoors, yardFixedSpans, indoorStyleOf, isYardPiece, outdoorStyle, overYard, yardPieceCount, yardPlaceText, yardRefusal, yardRefusalText, yardSpan, yardX } from '../home-campfire.js?v=a181dd48';
import { attachFireplaceFire } from '../fireplace-view.js?v=64a5c851';
import { attachFurnitureAnim, furnitureAnimState, setFurnitureAnimLite, setFurnitureAnimReducedMotion, tickFurnitureAnims } from '../furniture-anim.js?v=07756dc1';
import { attachHouseFlames, houseFlamesState, tickHouseFlames } from '../house-flames.js?v=9cfef9b4';
import { dressHouse, dressRoofTop, homeFrontsState, setHomeStreetOwner, setOwnLamps, tickHomeFronts } from '../home-front.js?v=2bdbed5c';
import { anyLampOn } from '../house-lamps.js?v=0549e6e7';
import { lightMoon } from '../moon-wallpaper.js?v=d4f73225';
import { FURNITURE_ANIM } from '../furniture-anim-data.js?v=bdb23c9e';
import { FALLBACK_MAX as WORLD_ART_FALLBACK_MAX, worldArtFor } from '../world-art.js?v=a1b0f089';
import { oneArmSignpost } from '../street-render.js?v=d3379cff';
import { ROCK_CATALOG } from '../mining.js?v=537631a3';
import { itemBaseCost } from '../vendor.js?v=d5eda565';
import {
  HOUSE_SIGN,
  IMG_BUBBLE_MS,
  houseSignArt,
  cultivateLandCheck,
  cultivationModeEnded,
  dailyImgCounters,
  houseSignCanExpand,
  imgBubbleText,
  imgRewardLine,
  imgRewards,
  normalizeRockFlags,
  readHowto,
  rockVerbs,
  ROCK_VERB_IDS,
} from '../magic-rock-home.js?v=11f070be';
import { getGameDayKey } from '../game-day.js?v=7985047b';
import { HOME_TICKET, HOME_TICKET_CLASS } from '../home-ticket.js?v=d9ecccbe';
import { nextBehind, pickFront, solidFrontFirst } from '../pick.js?v=7bd9233d';
import { MIN_GROUND_CLEARANCE, yCamOffsetAnchor, effectiveYCamOffset } from '../movement.js?v=9e4bf130';
import { LANDSCAPE_VIEW_W, landscapeWindow, rowRange, soilTiles } from '../landscape-reach.js?v=1f1b7239';
import { payDrop } from './drops-feature.js?v=e21183a1';
import { rollDropTable } from '../drop-tables.js?v=e2bd83de';
import { takeFromHouse } from '../ledger-house.js?v=b34f5c89';
import { STORAGE_TEXT, homeHeldCounts, isStorageClass, movesLoose, storagePickupLock } from '../home-storage.js?v=63f4b787';
import {
  DOOR_CLASS,
  DOOR_JOB_PHASES,
  DOOR_TEXT,
  addFloor,
  clearPendingDoor,
  createFloorsState,
  doorArtKey,
  doorDestination,
  doorJobId,
  doorJobPhases,
  doorLiftCheck,
  doorMoveAt,
  doorPlaceCheck,
  doorRole,
  EXPAND_DIALOG,
  FLOOR_PRICE_GLITCH,
  FLOOR_PRICE_PLANKS,
  MAX_FLOORS,
  expandHouseFloors,
  expandRowStatus,
  floorCount,
  floorDecor,
  floorJobClass,
  houseExpandView,
  itemsText,
  nextFloorCost,
  noteDoorPlaced,
  quoteHouseExpansion,
  quoteHouseUnexpand,
  slideDoor,
  unexpandHouseFloors,
} from '../home-floors.js?v=26e9921a';
import { topUpMetabolic } from '../metabolics.js?v=48f784bf';
import { anchorBottomCentre, standOnFeet } from '../sprite-feet.js?v=c6e48011';
import { drawnCopy } from '../drawn-copy.js?v=62b6da09';
import { DOOR_ACCESS_VERB, doorAccessVerb } from '../door-access.js?v=912fca03';
import { autoplayLog } from '../autoplay-log.js?v=55bb4823';
import { makeWorldLabel, WORLD_FONT_FAMILY } from '../world-text.js?v=965e337a';
import { farLayerTint, gradientColourAt, mixColour, starField } from '../sky-clock.js?v=1cff67cf';
import { HOUSE_ART_DIR, HOUSE_FROM_HOME_STYLE, HOUSE_STYLE_IDS, composeHouse, houseFitViewH, houseLabel, houseLayoutStyle, houseLot, isLotHouse, labQuarterHouseAllowed, labQuarterHouseChoices, lotHouse, normalizeHouse, houseLines, shownHouse } from '../home-house.js?v=389e2c38';
import { HOME_PLAQUE_URL, homePlaqueAt, homePlaqueView, ownArchitectPlaque, ownStaffPlaque, staffPlaqueAt, staffPlaqueView } from '../staff-plaque.js?v=ed3aeb9d';
import { TESTER_LAB_FRAME_STYLES, testerLabUnlockedTier } from '../tester-lab.js?v=ba8e4edc';
import { closeHousePicker, housePickerOpen, openHousePicker, refreshHousePicker } from '../ui/house-picker.js?v=12ac3ed2';
import { YARD_WALL_DX } from '../yard-wander.js?v=4d72ef53';
import { housePlace, isHomeMachineClass, towerPlace, isPlaceableClass } from '../home-machines.js?v=e2246135';
import { MAGIC_STICKS, REMOTE_MACHINES } from '../animal-husbandry.js?v=72bbbbf0';
import { CRAFTYBOT } from '../craftybot.js?v=f710d0e5';
import { pickRanks } from '../copy-picks.js?v=af198feb';
import { clockSkyView, farOrbLayer, multiplyColour } from '../sky-clock-view.js?v=6dc6a0c8';
import { lookOwnOrb } from '../sky-orb.js?v=e576c424';
import { drawStandMark } from '../home-stack-marks.js?v=34aa6132';
import { pcLabel } from '../pc-label.js?v=d54da634';
import { HOME_ROOM_MAX, cleanRoomNo, homeRoomNo, placeKey, setHomeRoomNo } from '../home-rooms.js?v=ad14001e';
import { APARTMENT, APARTMENT_BULB_LIGHT, APARTMENT_ROOM_TEXT, APARTMENT_TSID, apartmentCameraLeft, apartmentDecorSeed, apartmentInsidePoly, apartmentShotFrame, apartmentFloorLines, apartmentWalls, apartmentLedgeLines, apartmentOutside, isBogApartmentHere, normalizeApartmentAt, setBogApartment, skyBands } from '../apartment.js?v=1f3c9d6c';
import { isPhoneDevice } from '../touch-controls.js?v=c7f6f301';
import { FROUGHTFUL_VILLA_TSID, isBogApartmentStreet } from '../bog-apartments.js?v=6451e660';
import {
  BOG_APARTMENT,
  BOG_APARTMENT_STYLES,
  BOG_APARTMENT_TEXT,
  BOG_STYLE_META,
  activeBogStyleNow,
  bogAllLightsHidden,
  bogAllPodBounds,
  bogApartmentBackground,
  bogApartmentDoorSprite,
  bogApartmentHoleForeground,
  bogApartmentScene,
  bogApartmentShotFrame,
  bogApartmentSwitchSprite,
  bogBuiltInShelves,
  bogFurnitureBounds,
  bogFixturePicture,
  bogHiddenLightPods,
  bogLanternsIn,
  bogNearestPod,
  bogStyleSpec,
  resolveBogStyle,
  setActiveBogStyle,
} from '../bog-apartment.js?v=1793b281';
import { FIXTURE_EXITS, FIXTURE_TEXT, exitOf, fixtureBoxes, fixtureName } from '../apartment-fixtures.js?v=a7728a7d';
import { APT_DOOR, APT_LEFT_WALL_CLIP, APT_ROOM, APT_STYLE, apartmentRoom, aptPieceUrl, aptSwatchUrl, isAptTexture } from '../apartment-style.js?v=6ccc40d5';
import { TREEHOUSE, TREEHOUSE_FURNISHED_AT, TREEHOUSE_FURNISHINGS, TREEHOUSE_TEXT, TREEHOUSE_TSID, isGroundTreehouse, setTreehouseGround, treehouseCameraLeft, treehouseDecorSeed, treehouseFloorLines, treehouseGroundHere, treehouseLedge, treehouseLedgeY, treehouseBackGate, treehouseNightInside, TREEHOUSE_GROUND_FOOT_DY, treehouseRoof, treehouseShotFrame, treehouseSteps, treehouseYard, treehouseYardWalls } from '../treehouse.js?v=2073ab2a';
import { readVisitScene } from '../neighbours-mp.js?v=6ec34da2';
// #1123 part 2: a home bought back within a game day comes back as it was (js/home-buyback.js).
import { buybackDue, homeBuybackSnapshot, normalizeBuyback, restoreBuybackRoom } from '../home-buyback.js?v=15bf1209';
import { copyIcon } from '../books.js?v=a5500ec0';

export const HOMES_FEATURE_ID = 'homes';
/** #1060: the treehouse yard's Back Gate (treehouseGateSprite). */
export const TREEHOUSE_GATE_CLASS = 'treehouse_back_gate';
const HOME_STREET_TSID = 'RH_HOME_EXT';
/** The house (and its back yard); js/homes.js HOME_INTERIOR_TSID. */
const HOME_INTERIOR_TSID = 'RH_HOME_INT';
/**
 * G226: stacks dropped on a Tower floor keep their own key per floor. They
 * used to share the house's RH_HOME_INT, so they showed in the house and on
 * every floor and moved with the house when the back yard grew. In the source
 * the Tower is its own location (home.js 44-46 counts trophies on the street
 * and in the house only).
 * G231: stacks a save dropped on a floor before that stay in the house. A
 * row keeps no floor (world-items.js cleanRecord: id, class, count, x, y,
 * droppedAt), so a one-off move would carry the house's own stacks up to the
 * Tower too; in the house they are still in sight, where they also showed
 * before, and pick up and drop again on any floor.
 */
const TOWER_DROP_PREFIX = 'RH_HOME_TOWER_';
const HOUSE_FLOOR_DROP_PREFIX = 'RH_HOME_FLOOR_';
/** The widest view the parallax layers must cover (js/landscape-reach.js). */
const VIEW_W = LANDSCAPE_VIEW_W;
const DECO = 'assets/decos/groddle/';
/** #953: a house door's chooser picture: Tiny Speck's own way in (TSEngineAssets enter_home_door.png, CC0). */
export const HOME_DOOR_PICTURE = 'assets/sprites/loading/enter_home_door.webp';
/** The house interior and Tower floors: walk line of the room shell. */
const GROUND_Y = 620;
/**
 * The home street's walk line. Every home street is cloned from one of the
 * `*_high` templates (inc_data_homes_prod.js homes_exterior_configs 818-890,
 * config_base.js:235 START_EXT_TEMPLATE meadow_ext_default_high;
 * inc_homes.js homes_rebuild_exterior 2861-2912 clones the template geo and
 * homes_yard_rebuild 2309-2335 only moves l / r), so the street is as tall
 * with a Tower as without one. Measured on the archived street renders
 * (research/wayback/raw/home-images/homestreets, 720 px wide): the start yard
 * (3 + 8 segments of 150 px, config_base.js:216-217) renders 720x436 and the
 * full 40-segment yard 720x120, both a street 1,000 px tall; a Tower's foot
 * sits 104/120 down (LHVK368BJ1V2PKG, 9 floors, its top 70 px under the
 * street top), so the ground is about 870 px below the top.
 */
export const STREET_GROUND_Y = 870;
/** Saves before STREET_GROUND_Y kept home-street stacks on the old 620 line. */
const OLD_STREET_GROUND_Y = 620;
const STREET_LIFT = STREET_GROUND_Y - OLD_STREET_GROUND_Y;
/** The street's world height: the soil band under the walk line (bgLayer.worldH). */
export const STREET_WORLD_H = STREET_GROUND_Y + 102;
/**
 * The back yard's ground: the house's frame bottom, 43 + 17 px under the
 * floor (inc_homes.js homes_rebuild_floor: floor plat at -(43 + frame_height),
 * the left-open ramp down to y 0).
 */
export const BACK_YARD_GROUND_Y = GROUND_Y + 43 + 17;
/** The look items are placed for the old 620 px street (tools/home-styles/recipes.mjs). */
const YARD_LIFT = BACK_YARD_GROUND_Y - OLD_STREET_GROUND_Y;
/** Above this much of the avatar the house's left end is a wall (the post over the way in). */
const AVATAR_HEAD = 90;
const FURNITURE_Z = 12;
/**
 * FG_FURN (MiddleGroundRenderer.setupEndShapes 111-171; LocationRenderer.as 1465-1468): ceiling
 * and front pieces draw over your avatar (50), other players (49.x) and anything worn or carried
 * (the crown 60, the Crushers 58), under the Decorate ghost (95).
 */
const FURNITURE_FRONT_Z = 90;

// ---------------------------------------------------------------------------
// Pure helpers (tested in tests/homes-feature.test.js)
// ---------------------------------------------------------------------------

/** Mining's ROCK_CATALOG only knows the `_1` class of each rock family. */
export function rockClassFor(endClass) {
  return String(endClass || 'rock_metal_1').replace(/_\d+$/, '_1');
}

/** Resource-node classes and offsets a cultivation contributes, in order. */
export function cultivationNodes(item, now = Date.now()) {
  const def = cultivationDef(item?.protoClass);
  if (!def || item.depleted) return [];
  if (def.kind === 'node') {
    return def.nodes.map((node) => ({
      classTsid: node.classTsid === 'peat_1' ? item.endClass : node.classTsid,
      dx: node.dx,
      dy: node.dy,
    }));
  }
  if (def.kind === 'hive') return hiveFireflySpots(item, now).map((spot) => ({ classTsid: 'npc_firefly', ...spot }));
  return [];
}

/**
 * R5: what a yard draws for its cultivations, part by part: the one list the owner's yard
 * (spawnCultivations, with its live verbs) and a visitor's (drawVisitorYard, as stills) both draw
 * from, so a visit shows everything the owner sees. Parts: 'tower', 'proto' (worn out), 'rock',
 * 'garden', 'patch', 'art' (a pod's, mound's or hive's recovered art) and 'node' (each resource
 * node it carries: a Peat Bog, a Dirt Pile, a pod's barnacle or jellisac, a hive's Fireflies;
 * `node` is cultivationNodes' { classTsid, dx, dy }). Pure.
 */
export function yardDrawParts(items, now = Date.now()) {
  const parts = [];
  for (const item of items || []) {
    const def = cultivationDef(item?.protoClass);
    if (!def) continue;
    if (def.kind === 'tower') {
      parts.push({ part: 'tower', item, def });
      continue;
    }
    if (item.depleted) {
      parts.push({ part: 'proto', item, def });
      continue;
    }
    if (def.kind === 'rock' || def.kind === 'garden' || def.kind === 'patch') parts.push({ part: def.kind, item, def });
    if (def.art) parts.push({ part: 'art', item, def });
    for (const node of cultivationNodes(item, now)) parts.push({ part: 'node', item, def, node });
  }
  return parts;
}

/**
 * The resource-nodes keys (`<class>:<index>`) each cultivation owns, matching
 * resourcePlacementGroups / resourceSpawnPlan ordering.
 */
export function nodeKeyMap(items, now = Date.now()) {
  const counters = {};
  const out = new Map();
  for (const item of items) {
    const keys = [];
    for (const node of cultivationNodes(item, now)) {
      const cls = node.classTsid.startsWith('peat_') ? 'peat_1' : node.classTsid;
      const idx = counters[cls] || 0;
      counters[cls] = idx + 1;
      keys.push(`${cls}:${idx}`);
    }
    out.set(item.id, keys);
  }
  return out;
}

/**
 * The yard's live Patches in cultivation order, each with its patches-feature
 * plot key (`<patch|patch_dark>:<index>`) and, when `spotOf` is given, its
 * spot. A worn-out Patch is a proto and owns no plot. The one list the yard
 * drawing (spawnCultivations), the rekey (withRekey) and the pour targets
 * (soilKeyMap) read, so a tree is drawn on the Patch whose plot it is (#501).
 */
export function livePatchSlots(items, spotOf = null) {
  const counters = {};
  const out = [];
  for (const item of items) {
    if (cultivationDef(item.protoClass)?.kind !== 'patch' || item.depleted) continue;
    const idx = counters[item.endClass] || 0;
    counters[item.endClass] = idx + 1;
    out.push({ item, key: `${item.endClass}:${idx}`, spot: spotOf ? spotOf(item) : null });
  }
  return out;
}

/**
 * The patches feature's input for a yard: soilCounts and the `soil:<class>`
 * placement spots, in the order livePatchSlots keys them.
 */
export function yardSoilInput(items, spotOf) {
  const soilCounts = {};
  const soilPoints = {};
  for (const { item, spot } of livePatchSlots(items, spotOf)) {
    soilCounts[item.endClass] = (soilCounts[item.endClass] || 0) + 1;
    (soilPoints[`soil:${item.endClass}`] ||= []).push(spot);
  }
  return { soilCounts, soilPoints };
}

/** The patches-feature plot keys (`<patch|patch_dark>:<index>`) each Patch owns. */
export function soilKeyMap(items) {
  return new Map(livePatchSlots(items).map(({ item, key }) => [item.id, [key]]));
}

/** Re-key saved node states after a cultivation is removed. */
export function rekeyNodes(nodes = {}, before, after) {
  const out = {};
  for (const [id, newKeys] of after) {
    const oldKeys = before.get(id) || [];
    newKeys.forEach((key, i) => {
      if (oldKeys[i] && nodes[oldKeys[i]]) out[key] = nodes[oldKeys[i]];
    });
  }
  return out;
}

export function rockItems(items) {
  return items.filter((row) => cultivationDef(row.protoClass)?.kind === 'rock' && !row.depleted);
}

/**
 * #883: how far each of a visited yard's rows (the site's rocks `rock:<i>`, nodes `node:<cls>:<n>`,
 * Patches `<patch|patch_dark>:<n>`) moves to stand where the owner's game draws it: a stored save can
 * hold a cultivation the yard's rules settle elsewhere (normalizeCultivationState settleGardens: off
 * the signpost and fixtures), which the owner's game does on load and the site's rows (raw rx) do not.
 * `rawItems` the save's items as stored, `st` the same yard normalized. Map row id -> px.
 */
export function yardRowShifts(rawItems, st, now = Date.now()) {
  const rawRx = new Map((Array.isArray(rawItems) ? rawItems : []).map((r) => [Number(r?.id), Number(r?.rx)]));
  const byId = new Map((st?.items || []).map((item) => [item.id, item]));
  const shift = (item) => {
    const was = rawRx.get(Number(item?.id));
    return item && Number.isFinite(was) && Number.isFinite(item.rx) ? item.rx - was : 0;
  };
  const out = new Map();
  rockItems(st?.items || []).forEach((item, i) => out.set(`rock:${i}`, shift(item)));
  for (const [id, keys] of nodeKeyMap(st?.items || [], now)) for (const key of keys) out.set(`node:${key}`, shift(byId.get(id)));
  for (const [id, keys] of soilKeyMap(st?.items || [])) for (const key of keys) out.set(key, shift(byId.get(id)));
  return out;
}

/**
 * The street's saved rock slots after the rock list changed (index = order
 * among live rocks). A rock that is new here gets an empty slot (null), so
 * spawnMineRock starts it fresh and the others keep their own state.
 */
export function rekeyRocks(oldRocks = [], beforeIds = [], afterIds = []) {
  return afterIds.map((id) => {
    const at = beforeIds.indexOf(id);
    return at >= 0 ? oldRocks[at] ?? null : null;
  });
}

/** QA &cultwear=N: every cultivation wears out after N uses. */
export function qaWearOpts(raw) {
  const n = Math.floor(Number(raw));
  return Number.isFinite(n) && n > 0 ? { maxWear: n } : {};
}

/**
 * Move stacks dropped in the house by `dx` when the house's world x changes
 * (a back-yard expansion, or a save from before the back yard). Pure; returns
 * how many rows moved.
 */
export function shiftInteriorRows(rows, dx) {
  if (!Array.isArray(rows) || !dx) return 0;
  let moved = 0;
  for (const row of rows) {
    const x = Number(row?.x);
    if (!Number.isFinite(x)) continue;
    row.x = Math.round(x + dx);
    moved += 1;
  }
  return moved;
}

/**
 * G1327 (homes_unexpand 166-172): rows at x `from` or right of it move by `dx`. Pure; returns how
 * many moved.
 */
export function shiftRowsFrom(rows, from, dx) {
  if (!Array.isArray(rows) || !dx || !Number.isFinite(from)) return 0;
  let moved = 0;
  for (const row of rows) {
    const x = Number(row?.x);
    if (!Number.isFinite(x) || x < from) continue;
    row.x = Math.round(x + dx);
    moved += 1;
  }
  return moved;
}

/**
 * G232: rows whose x lies outside [lo, hi] are brought to that edge. Pure;
 * returns how many moved.
 */
export function clampRowsX(rows, lo, hi) {
  if (!Array.isArray(rows) || !(hi >= lo)) return 0;
  let moved = 0;
  for (const row of rows) {
    const x = Number(row?.x);
    if (!Number.isFinite(x)) continue;
    const next = Math.round(Math.max(lo, Math.min(hi, x)));
    if (next !== x) {
      row.x = next;
      moved += 1;
    }
  }
  return moved;
}

/** G226: the dropped-stack key of Tower floor `floor` (0 is the ground floor). */
export function towerDropTsid(floor) {
  return `${TOWER_DROP_PREFIX}${Math.max(0, Math.floor(Number(floor) || 0))}`;
}

/**
 * G226: the x-bearing rows Animal Husbandry keeps for one street (Guano and
 * Plop piles, yard animals, Magic Sticks, collectors, starved-piggy drops)
 * moved by `dx`. Pure; returns how many rows moved.
 */
export function shiftHusbandryRows(slot, dx) {
  if (!slot || !dx) return 0;
  let moved = 0;
  // Only the ground floor's rows (no `floor`): an upper floor's x is its own (the Tower's herd is kept apart, under `tower`).
  for (const key of ['guano', 'plops', 'animals', 'sticks', 'machines', 'starved']) moved += shiftInteriorRows(Array.isArray(slot[key]) ? slot[key].filter((r) => !(Number(r?.floor) > 0)) : slot[key], dx);
  return moved;
}

/** The Furniture Store (store 23) as a vendor profile for engine.openShop. */
export function furnitureStoreProfile() {
  return {
    key: 'furniture',
    id: 'street_spirit_furniture',
    storeId: FURNITURE_STORE.storeId,
    label: FURNITURE_STORE.label,
    badge: 'F',
    color: 0xa0703c,
    desc: 'Chairs, beds, sofas and doors for a house that is starting to feel like a home.',
    // #897/#1312: plus the Snap Frame (js/snap-frame.js) and framed Painting (js/furniture-painting.js).
    offers: [...FURNITURE_STORE.offers, SNAP_FRAME_OFFER, PAINTING_OFFER]
      .filter((offer) => ITEM_CATALOG[offer.classTsid] || FURNITURE_CATALOG[offer.classTsid])
      .map((offer) => ({
        classTsid: offer.classTsid,
        label: FURNITURE_CATALOG[offer.classTsid]?.label || nameOfItem(offer.classTsid),
        buyPrice: offer.cost,
        sellPrice: Math.max(1, Math.floor(offer.cost * FURNITURE_STORE.buyMultiplier)),
      })),
  };
}

/** Register furniture classes in the shared pack catalog (source label/desc/cost, stack 1). */
export function ensureFurnitureItems() {
  for (const def of Object.values(FURNITURE_CATALOG)) {
    ensureItem(def.classTsid, {
      label: def.label,
      desc: def.desc || `${def.label} for your house.`,
      baseCost: def.baseCost,
      stackMax: 1,
      // items/furniture_*.js has no no_donate tag: a shrine takes furniture, but never a bag (npc_shrine_*.js 323).
      donatable: !def.classTsid.startsWith('bag_'),
    });
  }
  // #782: the House Radio (ours): never sold, auctioned, mailed, given or traded (js/house-radio.js houseRadioRefusal).
  ensureItem(HOUSE_RADIO_CLASS, {
    label: HOUSE_RADIO_TEXT.name,
    desc: HOUSE_RADIO_TEXT.desc,
    icon: HOUSE_RADIO_ICON,
    baseCost: 0,
    stackMax: 1,
    sellable: false,
    donatable: false,
    tags: ['no_trade', 'no_auction', 'no_rube', 'no_vendor', 'no_mail', 'no_drop'],
  });
  // #1539: the Light Switch (ours, js/home-light-switch.js): comes with the home, never traded.
  ensureItem(LIGHT_SWITCH_CLASS, { ...LIGHT_SWITCH_ITEM, tags: [...LIGHT_SWITCH_ITEM.tags] });
  // G1375: the Glitchmas Tree keepsake (ours, CC0 tree_xmas): a thank you for the town tree, never traded.
  ensureItem(KEEPSAKE_CLASS, { ...KEEPSAKE_ITEM, tags: [...KEEPSAKE_ITEM.tags] });
  // Slice 3: its String of Lights (ours, pack 1's D icon), never traded either.
  ensureItem(STRING_CLASS, { ...STRING_ITEM, tags: [...STRING_ITEM.tags] });
  // The Group Hall's own furniture (ours, js/group-hall-furniture.js): the hall's, never traded.
  for (const c of [...HALL_FURNITURE_CLASSES, ...LIBRARY_FURNITURE_CLASSES]) ensureItem(c, hallFurnitureItem(c));
  // #1329 / I489: the Refrigerator (ours, js/refrigerator.js): crafted food-only home storage furniture.
  ensureItem(REFRIGERATOR_CLASS, { ...REFRIGERATOR_ITEM, tags: [...REFRIGERATOR_ITEM.tags], donatable: false });
  // G318: items/wall_segment.js 8.
  ensureItem('wall_segment', { label: 'Wall Segment', desc: 'On its own, it would just fall over. But among a house and other Wall Segments, it becomes the building block of home expansions. Useful for widening and adding floors to houses.' });
}

// ---------------------------------------------------------------------------
// Module state
// ---------------------------------------------------------------------------

// #1533: the ground floor opens on the yard (home-decor hasYardDoor); its rows reach the doorway.
let houseDecor = createHomeDecorState({ yardDoor: true });
let showroomActive = false;
/** Make It Yours (js/make-it-yours-quest.js): a decorate step done here; counts only in your own home, never the Showroom. */
function makeItYours(engine, step) {
  return makeItYoursStep(engine, MAKE_IT_YOURS_EVENTS[step], { showroom: showroomActive });
}
/** One decor slice per Tower floor; furniture storage is shared with the house (one furniture bag). */
let towerDecor = [];
/** The house's floors above the ground floor and their Doors (js/home-floors.js). */
let floors = createFloorsState();
/**
 * Your apartment's furniture (js/apartment.js): a room of its own, made on the first visit, its
 * furniture storage the house's (as a Tower floor's). Null until then.
 */
let aptDecor = null;

/**
 * Your treehouse's furniture (js/treehouse.js; storage is the house's, as the apartment's is), made the
 * first time you go in, and where you are in it ({ street, x, label }: the door's street), else null.
 */
let treeDecor = null;
let treeAt = null;
/**
 * #1123 part 2 (js/home-buyback.js): what the last sale of each kind of home set aside, for a rebuy within a
 * game day ({ apartment?, treehouse?, lot? }: the home, when, the room's arrangement and looks, its settings).
 */
let buyback = {};
/** Last treehouse spot entered (used by prepareHomePlace to return after a refused join). */
let lastTreeAt = null;
let treeLive = false;

/** Every room of the home: the house's floors, the Tower's, the apartment's and the treehouse's (#960 counts cases across them). */
function homeRooms() {
  return [houseDecor, ...(floors.upper || []), ...towerDecor, ...(aptDecor ? [aptDecor] : []), ...(treeDecor ? [treeDecor] : []), ...otherRoomDecors()];
}

// I417: whether a lamp is on in your house, and in a treehouse of yours, for the windows seen from outside.
setOwnLamps({ house: () => anyLampOn([houseDecor, ...(floors.upper || [])]), tree: (room) => anyLampOn([homeRoomParts('treehouse', room)?.decor]) });

/**
 * R99 (#1746, #1747, Austin 2026-12-23: "Give every home its own room"): aptDecor, aptCult and bogCult (treeDecor
 * and treeCult) are the room of the apartment (treehouse) shown now or last, js/homes.js homeRoomNo; the rooms of
 * the others you hold wait here by their number ({ decor, cult, bog }).
 */
const otherRooms = { apartment: new Map(), treehouse: new Map() };

function otherRoomList() {
  return Object.entries(otherRooms).flatMap(([kind, rooms]) => [...rooms].map(([room, row]) => ({ kind, room, ...row })));
}

/** The furniture of the rooms not shown, sharing the house's furniture storage as the shown ones do. */
function otherRoomDecors(kind = '') {
  const out = otherRoomList().filter((r) => r.decor && (!kind || r.kind === kind)).map((r) => r.decor);
  for (const d of out) {
    d.storage = houseDecor.storage;
    d.styles = houseDecor.styles ||= {};
  }
  return out;
}

function otherRoomCults() {
  return otherRoomList().flatMap((r) => [r.cult, r.bog]).filter(Boolean);
}

/** A room's garden states carry its number, so two rooms' restoration projects never share an id (home-cultivation.js restoreJobId). */
function tagRoom(row, room) {
  for (const st of [row.cult, row.bog]) if (st && room) st.homeRoom = room;
  return row;
}

/** Shows room `n` of `kind`: the one shown before waits with the others; a room never used starts empty. */
export function useHomeRoom(kind, n) {
  const next = cleanRoomNo(n);
  const was = homeRoomNo(kind);
  const rooms = otherRooms[kind];
  if (!rooms || next === was) return next;
  const apt = kind === 'apartment';
  const shown = apt ? { decor: aptDecor, cult: aptCult, bog: bogCult } : { decor: treeDecor, cult: treeCult, bog: null };
  rooms.delete(was);
  if (shown.decor || shown.cult || shown.bog) rooms.set(was, tagRoom(shown, was));
  const row = rooms.get(next) || { decor: null, cult: null, bog: null };
  rooms.delete(next);
  if (apt) {
    aptDecor = row.decor;
    aptCult = row.cult;
    bogCult = row.bog;
  } else {
    treeDecor = row.decor;
    treeCult = row.cult;
  }
  setHomeRoomNo(kind, next);
  return next;
}

/** Room `n` of `kind`, shown or not: { decor, cult, bog }, or null for one never used. */
function homeRoomParts(kind, n) {
  if (cleanRoomNo(n) !== homeRoomNo(kind)) return otherRooms[kind]?.get(cleanRoomNo(n)) || null;
  return kind === 'apartment' ? { decor: aptDecor, cult: aptCult, bog: bogCult } : { decor: treeDecor, cult: treeCult, bog: null };
}

/** One room as the save keeps it: its furniture (storage and styles are the house's), radio choice and gardens; null when never used. */
function roomSaved(kind, { decor: d, cult: c, bog = null }) {
  if (!d && !c && !bog) return null;
  const { storage, styles, houseRadio, yard, ...rest } = d || {};
  return {
    ...rest,
    ...(d && houseRadioState().owned ? { houseRadio: roomRadioState(d) } : {}),
    ...(c ? { [kind === 'treehouse' ? 'yard' : 'balcony']: c } : {}),
    ...(bog ? { bogCellar: bog } : {}),
  };
}

/** Every used room of `kind` as the save keeps them: { first, rest }: room 0, and the others by number. */
function roomsSaved(kind) {
  const all = new Map(otherRooms[kind]);
  all.set(homeRoomNo(kind), kind === 'apartment' ? { decor: aptDecor, cult: aptCult, bog: bogCult } : { decor: treeDecor, cult: treeCult });
  const rest = {};
  let first = null;
  for (const [room, row] of [...all].sort((a, b) => a[0] - b[0])) {
    const saved = roomSaved(kind, row);
    if (!saved) continue;
    if (room) rest[room] = saved;
    else first = saved;
  }
  return { first, rest };
}

/** A saved room read back ({ decor, cult, bog }); `bogStyle` its Bottletree layout where the save has none yet. */
function roomLoaded(kind, row, bogStyle = null) {
  if (!row || typeof row !== 'object') return { decor: null, cult: null, bog: null };
  const own = (k) => (row[k] && typeof row[k] === 'object' ? row[k] : null);
  if (kind === 'treehouse') {
    const { yard, ...rest } = row;
    return { decor: normalizeHomeDecorState({ ...rest, ...treehouseDecorSeed() }), cult: own('yard') ? createTreeYardState(yard) : null, bog: null };
  }
  return {
    decor: normalizeHomeDecorState({ ...row, ...apartmentDecorSeed() }, bogStyle || bogStyle === false ? { bogStyle } : null),
    cult: own('balcony') ? createBalconyState(row.balcony) : null,
    bog: own('bogCellar') ? createBogCellarState(row.bogCellar) : null,
  };
}

/** The rooms of `kind` from a save: `at` is the home you were in (its room is the one shown), else room 0. */
function restoreRooms(kind, slice, at, bogStyle) {
  const saved = new Map();
  if (slice?.[kind] && typeof slice[kind] === 'object') saved.set(0, slice[kind]);
  const more = slice?.[`${kind}Rooms`];
  for (const [k, row] of Object.entries(more && typeof more === 'object' && !Array.isArray(more) ? more : {})) if (cleanRoomNo(k) && row && typeof row === 'object') saved.set(cleanRoomNo(k), row);
  const shown = cleanRoomNo(at?.room);
  otherRooms[kind].clear();
  for (const [room, row] of saved) if (room !== shown) otherRooms[kind].set(room, tagRoom(roomLoaded(kind, row), room));
  setHomeRoomNo(kind, shown);
  return tagRoom(roomLoaded(kind, saved.get(shown), bogStyle), shown);
}
/**
 * Your apartment's balcony (home-cultivation.js BALCONY_BED; inventions: apartment-balcony): what grows
 * in its bed, made the first time (the template's 2 x 2 garden), kept with the apartment in the save.
 */
let aptCult = null;
/** Froughtful Villa Bog Apartment subterranean root cellar (home-cultivation.js BOG_CELLAR_BED), kept apart from tower balconies. */
let bogCult = null;
/** Lane treeyard: your treehouse's garden yard (home-cultivation.js TREE_YARD_BED), made the first time you are in it. */
let treeCult = null;
let aptDemoDone = false;
/** Where you are in your apartment, or going into it ({ street, lot, label, hall }: js/apartment.js), else null. */
let aptAt = null;
/** Last apartment spot entered (used by prepareHomePlace to return after a refused join). */
let lastAptAt = null;
/**
 * The apartment has been on screen since the game loaded: leaving home then ends it. A game loading
 * into a stay in the apartment first loads a world street under it (game.js boot), which must not.
 */
let aptLive = false;
/** Where to stand after a Door between floors: room x, used once. */
let floorArrivalX = null;
/**
 * #669: a fall through a hole in an upper floor (js/home-floor-holes.js) under way: { from, to,
 * walls (the room x the feet stay between), x (room x to land at, set at the floor change), at
 * (ms), lines (the walk lines before the cut), entering }, or null.
 */
let holeFall = null;
/** #669: your room x last frame on this floor (null on the first frame in a room) and the scene it was read in. */
let holePrevX = null;
let holeScene = null;
/** #1762: hole id the avatar arrived inside (Door/reload/Decorate); ignored until feet step clear of it once. */
let holeGraceId = null;
/** QA: the last fall (fell:<from>-><to>@<room x>). */
let holeLast = '';
/** #669: arriving from a fall, feet start this far over the walk line of the floor below (once). */
let floorArrivalFall = null;
let doorLast = '';
/** The home-street walk line the save was made on (old saves: 620); see liftOldStreetRows. */
let savedStreetGround = STREET_GROUND_Y;
/** The decor being shown and edited: the house, or the Tower floor you stand on. */
let decor = houseDecor;
let cult = createCultivationState();
/** The house's back yard (inc_homes.js cfg.yard_expansions, its cultivations). */
let backCult = createBackYardState();
/** The house's left end (interior world x) the stacks dropped indoors were saved against; null: not yet known. */
let savedHouseX = null;
/** G1285: the house file this house was laid from (js/house-file-loader.js), so a reload keeps the house as changed since. */
let houseFileFrom = null;
let mode = null; // 'decorate' | 'cultivate' | null
let tab = 'furniture';
let placing = null; // { kind: 'furniture'|'cultivation'|'fixture', classTsid|protoClass, moveId?, id? (a fixture's) }
/** #1189: while a carried piece is over the yard, '' or 'over' (the tray greys what stays indoors) or 'full' (the yard holds YARD_MAX_PIECES). */
let trayYard = '';
let selected = null; // { kind, id }
/** #1539: the Light Switch being wired in Decorate ({ id }), or null. */
let wiring = null;
// QA: the last move of each movable fixture (moved:<rx> | usual | refused:<why>), by id.
const fixtureLast = { mailbox: '', rock: '', dispatcher: '', radio: '' };
let stamping = null; // { kind: 'wall'|'floor'|'ceiling', key } while a swatch is on the cursor
let stampHover = null; // { kind, segment?, center?, podId? } under the cursor
// I571 (Austin 2026-12-19, Explainer dec-19-afternoon-check call 8, ours): in a Bog apartment, whether a swatch
// papers the whole apartment ('all') or only the pod it is stamped in ('room', Decorate's "This room").
let bogPaintScope = 'all';
let scene = null; // live scene context while a home room is shown
let houseVisits = 0; // butler_hint_counters visited_my_house
let lastHomeRoom = null; // 'house' | 'tower' | 'street' while at home, null away
let pointer = { x: 0, y: 0, inside: false };
let lastNodeCheck = 0;
let demoDone = false;
/** G358: the style the picker previews on a placed piece ({ id, upgradeId }), or null. */
let upgradePreview = null;
let furnupLast = '';
/** FURNSELL QA: currants spent on styles this session. */
let furnupSpent = 0;
let autoplay = null;
let ui = null;
/**
 * The Vine Radio nudge (vine-radio-feature tickNudge, Austin 2026-12-06): the note shown by the
 * Cultivate button on your home street ('' none), and whether the button has had its one pulse.
 */
let cultivateNudge = { text: '', pulsed: false };
/** #687: HouseExpandDialog is open (Decoration Mode's Expand), and what it last drew. */
let expandOpen = false;
let expandDrawn = '';
/** #789: which HouseExpandDialog is open: 'house' (Expand) or 'tower' (Classic's Add floor). */
let expandKind = 'house';
/** The chosen street style (inc_homes.js cfg.style on the exterior); null: the purchase look's. */
let streetStyle = null;
/** #1316 (I485): bought street and yard styles kept in a free Wardrobe-style library. */
let ownedStreetStyles = [];
let ownedYardStyles = [];
let stylePick = null; // the style highlighted in the Change Style dialog
let stylePreview = null; // a picked style shown on the street before you pay for it
let styleDemoDone = false;
let styleDialogDemoDone = false;
/** The chosen back-yard style (cfg.style on the interior); null: START_INT_TEMPLATE. */
let yardStyle = null;
let yardPreview = null; // a picked yard style shown behind the dialog
let yardStyleDemoDone = false;
let yardDemoDone = false;
// G226: the Magic Rock's pc.magic_rock flags (js/magic-rock-home.js) and its yard target.
let rockFlags = {};
let rockTarget = null;
let rockDemoDone = false;
// G232: the game day the rock last handed over its iMG (the daily counter cultivation_img_rewards).
let rockImgDay = null;
let rockBubbled = false; // the "I have some iMG for you" bubble, once a visit
let rockBubble = null; // its handle, faded out when the iMG is handed over
let rockSubtitleAt = 0;
// G226: the home street's house x the street's stacks and piles were saved against.
let savedStreetHouseX = null;

/** The house itself, its ground floor (#1064: the scene's own place 'house', never "an interior that is not X"): its back yard is left of it. */
function inHouse() {
  return scene?.room === 'interior' && scene.place === 'house';
}

/** Your treehouse (js/treehouse.js), shown now. */
function inTreehouse() {
  return scene?.room === 'interior' && scene.treehouse === true;
}

/** Your apartment (js/apartment.js), shown now. */
function inApartment() {
  return scene?.room === 'interior' && scene.apartment === true;
}

/** Your Froughtful Villa Bog Apartment (js/bog-apartment.js), shown now. */
function inBogApartment() {
  return inApartment() && scene?.background?.bogApartment === true;
}

/** The house floor shown now: 0 the ground floor, null on a Tower floor, in your apartment or treehouse, or outside. */
function houseFloorHere() {
  if (inHouse()) return 0;
  // #1064: an upper floor of the house names its floor (houseFloorScene); any other interior is not the house.
  if (scene?.room === 'interior' && scene.tower == null && Number(scene.houseFloor) > 0) return Number(scene.houseFloor);
  return null;
}

/** #669 / #1364: upper floor you can fall through a hole from ({ kind: 'house'|'tower', floor }), else null. */
function holeFloorHere() {
  const house = houseFloorHere();
  if (house > 0) return { kind: 'house', floor: house };
  if (scene?.room === 'interior' && !scene.construction && Number(scene.tower) > 0) return { kind: 'tower', floor: Number(scene.tower) };
  return null;
}

/** #774: the machines in the back yard a cultivation there keeps clear of (features/home-machines-feature homeYardMachines). */
function yardMachinesFor(engine, state = activeCult()) {
  if (!isBackYard(state)) return [];
  const rows = engine?.query?.('homeYardMachines', engine);
  return Array.isArray(rows) ? rows : [];
}

/** Where Cultivate works: the home street, the house (its back yard), your apartment (its balcony) or your treehouse (its yard). */
function inYard() {
  return scene?.room === 'street' || inHouse() || inApartment() || inTreehouse();
}

/** The yard Cultivate works on here: the back yard in the house, the root cellar in Froughtful Villa, the balcony in a tower apartment, else the home street. */
function activeCult() {
  if (inBogApartment()) return bogCellarCult();
  if (inApartment()) return balconyCult();
  if (inTreehouse()) return treeYardCult();
  return inHouse() ? backCult : cult;
}

function yardTsid(state = activeCult()) {
  if (isBalcony(state) || isBogCellar(state)) return APARTMENT_TSID;
  if (isTreeYard(state)) return TREEHOUSE_TSID;
  return isBackYard(state) ? HOME_INTERIOR_TSID : HOME_STREET_TSID;
}

/** The ground a cultivation stands on: on the balcony its spot's (BALCONY_BED spots' y), in a bog root cellar its floor, else the yard's. */
function itemGroundY(st, item) {
  if (isBogCellar(st)) return BOG_CELLAR_BED.groundY;
  if (isBalcony(st)) return balconySpotY(item?.rx);
  return yardGroundY(st);
}

/**
 * How near the viewer a cultivation stands (item-bands.js depthZ): on the balcony its spot's depth, so
 * the bed in front draws over the one behind (a tree in a front Patch over the garden, at every stage);
 * a yard's or bog root cellar's cultivations stand on one line (null).
 */
function itemDepth(st, item) {
  if (isBalcony(st)) return balconySpotDepth(item?.rx);
  return null;
}

function yardGroundY(state = activeCult()) {
  if (isBogCellar(state)) return BOG_CELLAR_BED.groundY;
  if (isBalcony(state)) return BALCONY_BED.groundY;
  if (isTreeYard(state)) return treehouseYard().floorY;
  return isBackYard(state) ? BACK_YARD_GROUND_Y : STREET_GROUND_Y;
}

/** The house's left end in interior world x: the back yard's width (home_get_yard_size). */
function houseX0() {
  return homeStreetLayout(backCult).houseX;
}

/** Where the room starts in this scene's world x (0 on Tower floors and the street). */
function roomX0() {
  return scene?.background?.houseX || 0;
}

/** Vertical room offset in world y (0 everywhere except Bog Apartment pods whose floor sits above INTERIOR.floorY). */
function roomY0() {
  return scene?.background?.houseY || 0;
}

function toRoom(p) {
  // #1189: over a yard that is part of this room's place, a Camp Fire Pit may be let go there (snapPlacement).
  const yard = furnitureYard();
  const bog = inBogApartment()
    ? { bogStyle: scene?.bogStyle || activeBogStyleNow() }
    : (inApartment() ? { bogStyle: false } : null);
  return { x: p.x - roomX0(), y: p.y - roomY0(), ...(yard ? { yard } : {}), ...(bog || {}) };
}

/**
 * #1189 (ours, js/home-campfire.js): the yard this room's furniture may stand in (a Camp Fire Pit), in room
 * x ({ left, right, y }: yardSpan), or null: your treehouse's garden yard (from past the Back Gate to the round
 * wall, or a Ground treehouse's yard's end) and your house's back yard on its ground floor (from its far end to
 * the foot of the ramp up into the house). Never a Tower floor, an upper floor, the apartment or a hall room.
 */
function furnitureYard() {
  if (!scene || scene.room !== 'interior' || scene.construction) return null;
  if (inTreehouse()) {
    const Y = treehouseYard();
    const gate = treehouseBackGate();
    // #1333: unlock the full yard to Y.right (including the ~330 px under-deck porch area from wallX=60 to trunk=390
    // on hanging treehouses), splitting vertically at mid-height so pointers over the deck still land indoors.
    const ground = { left: gate.x + gate.half, right: Y.right, y: Y.floorY };
    const split = !Y.floorLevel && Y.right > TREEHOUSE.back.wallX
      ? { splitX: TREEHOUSE.back.wallX, splitY: Math.round((INTERIOR.floorY + Y.floorY) / 2) }
      : {};
    return yardSpan({ ...ground, ...split, spans: [...yardCultSpans(treeYardCult()), ...yardThingSpans(ground)] }, TREEHOUSE.x0);
  }
  if (inBogApartment()) {
    const C = BOG_APARTMENT.cellar;
    const spec = bogStyleSpec(scene?.bogStyle || activeBogStyleNow());
    const y0 = roomY0();
    const topY = Number.isFinite(spec?.cellarTopY) ? spec.cellarTopY : C.topY;
    return yardSpan({ left: C.left, right: C.right, y: C.floorY - y0, splitX: -1000, splitY: topY - y0, spans: yardCultSpans(bogCellarCult()) }, roomX0());
  }
  if (inHouse() && roomX0() > 0) {
    const ground = { left: 0, right: roomX0() - YARD_DROP_EDGE, y: BACK_YARD_GROUND_Y };
    return yardSpan({ ...ground, spans: [...yardCultSpans(backCult), ...yardThingSpans(ground)] }, roomX0());
  }
  return null;
}

/** The engine whose scene the yard is in (set as the interior's targets are made), for its fixed things. */
let yardEngine = null;

/** #1189: the world spans of the yard's fixed things on show (yardFixedSpans: the Magic Rock, a Craftybot's box). */
function yardThingSpans(ground) {
  const things = [];
  for (const t of yardEngine?.interactables || []) {
    const s = t?.sprite;
    if (!YARD_FIXED_CLASSES.includes(t?.classId) || !s || s.destroyed || s.visible === false) continue;
    try {
      const lb = s.getLocalBounds();
      const k = Math.abs(s.scale?.x || 1);
      things.push({ classId: t.classId, x1: s.x + lb.x * k, x2: s.x + (lb.x + lb.width) * k, y: s.y });
    } catch { /* not drawn yet */ }
  }
  return yardFixedSpans(things, ground);
}

/** #1189: the world spans a yard's cultivations stand on (a Camp Fire Pit keeps clear of them). */
function yardCultSpans(st) {
  try {
    return st ? cultivationSpans(st, cultivationArtHalf) : [];
  } catch {
    return [];
  }
}

function publish(engine) {
  if (!engine) return;
  engine.setData('homeMode', mode || '');
  engine.setData('homeDecorPlaced', decor.placed.length);
  engine.setData('homeDecorStorage', Object.values(decor.storage).reduce((a, b) => a + b, 0));
  engine.setData('homeDecorWall', decor.wall);
  engine.setData('homeDecorWalls', (decor.walls || []).join(','));
  engine.setData('homeStamping', stamping ? `${stamping.kind}:${stamping.key}` : '');
  engine.setData('homeDecorFloor', decor.floor);
  engine.setData('homeDecorCeiling', decor.ceiling);
  engine.setData('homeQuietDecor', decor?.quietDecor ? 'on' : 'off');
  engine.setData('homeDecorSegments', decor.wallSegments);
  engine.setData('homeDecorClasses', [...new Set(decor.placed.map((p) => p.classTsid))].length);
  engine.setData('homeCultivations', cult.items.map((row) => `${row.protoClass.replace('proto_', '')}@${row.rx}`).join(','));
  engine.setData('homeProtos', cult.items.filter((row) => row.depleted).map((row) => `${row.protoClass.replace('proto_', '')}:${restoreJobId(row)}`).join(','));
  engine.setData('homeLifespan', cult.items.filter((row) => !row.depleted && cultivationDef(row.protoClass)?.kind !== 'tower')
    .map((row) => `${row.protoClass.replace('proto_', '')}:${lifespanMultiplier(row).toFixed(2)}`).join(','));
  engine.setData('homeYard', `${cult.yardLeft},${cult.yardRight}`);
  engine.setData('homeBackCultivations', backCult.items.map((row) => `${row.protoClass.replace('proto_', '')}@${row.rx}`).join(','));
  engine.setData('homeBackYard', backCult.yardLeft);
  engine.setData('homeBackYardWidth', houseX0());
  engine.setData('homeHouseX', roomX0());
  engine.setData('homeYardStyle', currentYardStyle(engine));
  engine.setData('homeYardShown', yardPreview || '');
  engine.setData('homeSelected', selected ? `${selected.kind}:${selected.id}` : '');
  // #1715: where the built-in things of your Bog apartment are ("key@x,y", world middles).
  engine.setData('homeBuiltins', builtinBoxes().map((b) => `${b.key}@${b.x + b.w / 2},${b.y + b.h / 2}`).join(' '));
  // BUILDER: the tray tab and filter, and what moves the thing you carry.
  engine.setData('homeTray', mode === 'decorate' ? `${tab}:${trayFilter}` : mode || '');
  engine.setData('homeCarry', placing ? carryBy : '');
  // HOMEMAIL / PORCH: where the Mail Dispatcher, the Mailbox and the Magic Rock stand (world x) and
  // each one's saved spot (or usual), the last move.
  for (const [id, spot, last] of [['dispatcher', 'homeDispatcher', 'homeDispatcherLast'], ['mailbox', 'homeMailboxSpot', 'homeMailboxMove'], ['rock', 'homeRockSpot', 'homeRockMove']]) {
    const fx = fixtureWorldX(id);
    engine.setData(spot, fx == null ? '' : `${Math.round(fx)}:${savedFixtureRx(cult, id) ?? 'usual'}`);
    engine.setData(last, fixtureLast[id]);
  }
  // Report 153: whether the owner has put the Mail Dispatcher away (saved with the street).
  engine.setData('homeDispatcherAway', dispatcherAway(cult) ? '1' : '0');
  // G1245: the Vine Radio's spot (world x and saved spot or usual), whether it is out, its last move.
  const radioX = fixtureWorldX('radio');
  engine.setData('homeRadioSpot', radioX == null ? '' : `${Math.round(radioX)}:${savedFixtureRx(cult, 'radio') ?? 'usual'}`);
  engine.setData('homeRadioOut', radioOut(cult) ? '1' : '0');
  engine.setData('homeRadioMove', fixtureLast.radio);
  // G358: placed pieces' upgrades (class:id), the open picker and the last upgrade.
  engine.setData('furnupPlaced', decor.placed.filter((p) => p.upgradeId).map((p) => `${p.classTsid}:${p.upgradeId}`).join(','));
  engine.setData('furnupStored', Object.entries(decor.styles || {}).map(([c, rows]) => rows.map((r) => `${c}:${r.upgradeId || 0}`).join(',')).filter(Boolean).join(','));
  engine.setData('furnupPicker', upgradePickerOpen() ? `${upgradePickerState().pieceId}:${upgradePickerState().chosen ?? ''}` : '');
  engine.setData('furnupLast', furnupLast);
  engine.setData('furnupSpent', String(furnupSpent));
  engine.setData('homePlacing', placing ? placing.classTsid || placing.protoClass || '' : '');
  engine.setData('homeStreetStyle', currentStreetStyle(engine));
  engine.setData('homeStylePick', ui?.styles && !ui.styles.hidden ? stylePick || '' : '');
  engine.setData('homeStyleShown', stylePreview || '');
  engine.setData('homeRock', Object.entries(rockFlags).map(([k, v]) => `${k}:${v}`).join(','));
  engine.setData('homeRockX', rockTarget?.sprite && !rockTarget.sprite.destroyed ? Math.round(rockTarget.sprite.x) : '');
  engine.setData('homeRockImg', rockImgToCollect(engine));
  engine.setData('homeRockSubtitle', liveRock()?.subtitle || '');
  engine.setData('homeSign', ui?.sign && !ui.sign.hidden ? '1' : '');
  engine.setData('homeStreetHouseX', savedStreetHouseX ?? '');
  engine.setData('homeFloor', houseFloorHere() ?? '');
  engine.setData('homeFloors', floorCount(floors));
  engine.setData('homeDoorPending', floors.pending ? `${floors.pending.floor}:${floors.pending.id}` : '');
  engine.setData('homeDoorLast', doorLast);
  // #669: the holes in this floor (id:x1-x2, room x) and the last fall through one.
  engine.setData('homeHoles', holesHere().map((h) => `${h.upgradeId}:${h.x1}-${h.x2}`).join(','));
  engine.setData('homeFallLast', holeLast);
  publishArrange(engine);
}

// ---------------------------------------------------------------------------
// Tower floors (js/home-tower.js, features/home-tower-feature.js)
// ---------------------------------------------------------------------------

/** A Tower floor's decor: config_base.js towers start textures, the 6 wall segments of tower.js. */
function towerFloorDecor(index) {
  while (towerDecor.length <= index) {
    towerDecor.push(createHomeDecorState({
      wall: TOWER_CONFIG.START_TEXTURE_WALL,
      floor: TOWER_CONFIG.START_TEXTURE_FLOOR,
      ceiling: TOWER_CONFIG.START_TEXTURE_CEILING,
      wallSegments: TOWER_GEO.wallSegments,
      layout: 'tower',
      starterKit: true,
    }));
  }
  const slice = towerDecor[index];
  slice.storage = houseDecor.storage;
  slice.styles = houseDecor.styles ||= {};
  slice.wallSegments = TOWER_GEO.wallSegments;
  slice.layout = 'tower';
  return slice;
}

/** The unfinished floor while a new one is going up (not decoratable, never saved). */
function constructionDecor() {
  return createHomeDecorState({ wall: 'grey_unfinished', floor: 'starter_crappy', ceiling: 'starter_crappy_ceiling', wallSegments: TOWER_GEO.wallSegments, layout: 'tower', starterKit: true });
}

function inTower() {
  return scene?.tower != null;
}

/** An upper house floor's decor: the house's furniture storage and width (homes_extend keeps floors alike). */
function houseFloorDecor(index) {
  const slice = floorDecor(floors, houseDecor, index);
  if (!slice || slice === houseDecor) return slice;
  slice.storage = houseDecor.storage;
  slice.styles = houseDecor.styles ||= {};
  slice.wallSegments = houseDecor.wallSegments;
  slice.layout = 'house';
  return slice;
}

/** Cultivation Mode's words on the balcony (ours: Glitch's apartments had no Cultivate). */
export const BALCONY_CULT_TEXT = Object.freeze({
  strip: 'Things to grow on your balcony',
  choose: 'Choose one to see where it fits in your balcony\'s bed.',
  carry: 'Walk or point to a free spot in the bed, then Place it. Esc cancels.',
  note: 'Your balcony\'s bed has room for two. A tree grows in a Patch. Each one costs a little more than the last.',
  /** The bed full: said in the shelf's note, and on each card (disabled, BALCONY_TEXT.full on hover). */
  full: 'Your balcony\'s bed is full. Remove something to grow something else.',
  fullCost: 'Full',
  placed: (label, cost) => `You imagined a ${label} onto your balcony for ${cost.toLocaleString()} iMG.`,
  removed: (label) => `You removed the ${label} from your balcony.`,
});

/** Your apartment's balcony (BALCONY_BED), made the first time with its 2 x 2 garden. */
function balconyCult() {
  if (!aptCult) aptCult = tagRoom({ cult: createBalconyState() }, homeRoomNo('apartment')).cult;
  return aptCult;
}

/** Your Froughtful Villa Bog Apartment subterranean root cellar (BOG_CELLAR_BED), made the first time with its starter garden and two Patches. */
function bogCellarCult() {
  if (!bogCult) bogCult = tagRoom({ cult: createBogCellarState() }, homeRoomNo('apartment')).cult;
  return bogCult;
}

/** Lane treeyard: your treehouse's garden yard (TREE_YARD_BED), made the first time: its garden and three Patches. */
function treeYardCult() {
  if (!treeCult) treeCult = tagRoom({ cult: createTreeYardState() }, homeRoomNo('treehouse')).cult;
  return treeCult;
}

/** Your treehouse's decor (js/treehouse.js), made the first time: the house's furniture storage, its fixed width. */
function treehouseDecor() {
  if (!treeDecor) treeDecor = createHomeDecorState(treehouseDecorSeed());
  treeDecor.storage = houseDecor.storage;
  treeDecor.styles = houseDecor.styles ||= {};
  treeDecor.wallSegments = TREEHOUSE.wallSegments;
  treeDecor.layout = 'house';
  return treeDecor;
}

/** Your apartment's decor (js/apartment.js), made the first time: the house's furniture storage, its fixed width. */
function apartmentDecor() {
  if (!aptDecor) aptDecor = createHomeDecorState(apartmentDecorSeed());
  aptDecor.storage = houseDecor.storage;
  aptDecor.styles = houseDecor.styles ||= {};
  aptDecor.wallSegments = APARTMENT.wallSegments;
  aptDecor.layout = 'house';
  return aptDecor;
}

/** Bridge the Tower feature uses onto the cultivation state (it never imports this file). */
const towerBridge = {
  towerItem: () => towerItem(cult),
  /** G231: the home street's Magic Rock (the Tower quest's bubbles and subtitle), or null. */
  rock: () => (liveRock()?.state?.room === 'street' ? liveRock() : null),
  towerWorldX() {
    const item = towerItem(cult);
    return item ? cultivationWorldX(item) : null;
  },
  /** #1009: the home street's walk line, where the Tower stands (its roof hatch's way out). */
  streetGroundY: () => STREET_GROUND_Y,
  markBuilt() {
    const item = towerItem(cult);
    if (item) item.endClass = TOWER_CHASSIS;
  },
  /** QA: put a Tower in the yard (proto or built) at the first free spot right of the house. */
  seedTower(built = false) {
    if (towerItem(cult)) return towerItem(cult);
    cult.yardRight = Math.max(cult.yardRight, 2);
    const rich = { level: 60, imagination: 1e9 };
    const rx = nearestFreeRx(cult, TOWER_PROTO, 640);
    const res = rx == null ? null : cultivate(cult, rich, TOWER_PROTO, rx, { now: Date.now() });
    if (res?.ok && built) res.item.endClass = TOWER_CHASSIS;
    return res?.item || null;
  },
  /** QA autoplay: cultivate the Tower with the player's own level and imagination. */
  cultivateTower(engine) {
    const rx = nearestFreeRx(cult, TOWER_PROTO, 640);
    if (rx == null) return { ok: false, reason: 'no_room' };
    beginCultivate(engine, TOWER_PROTO, { confirmed: true });
    return placeAtPointer(engine, { x: homeStreetLayout(cult).houseX + rx, y: STREET_GROUND_Y });
  },
  removeTower(engine) {
    const item = towerItem(cult);
    if (!item) return false;
    return towerApi.requestRemove(engine, item, () => {
      uncultivate(engine, item.id);
      engine.refreshHomeScene?.();
    });
  },
};

// ---------------------------------------------------------------------------
// Scene: the house interior
// ---------------------------------------------------------------------------

/** Back-buffer pixels per world pixel (render-density.js) above which the 3x pieces load. */
export function wantsHiresPieces(engine) {
  const scale = engine?.resolution || 1;
  return wantsHiresDecos(scale);
}

/** #1382: true when a ceiling texture key or piece name is Glitch's wooden greenhouse ceiling. PURE. */
export function isGreenhouseCeiling(key) {
  const s = String(key || '').trim();
  return s === 'test_greenhouse_ceiling' || s.startsWith('test_greenhouse_ceiling_');
}

function parseHexColor(v, fallback) {
  if (typeof v === 'number' && Number.isFinite(v)) return v & 0xffffff;
  if (typeof v === 'string') {
    const clean = v.replace(/^#/, '').trim();
    if (/^[0-9a-f]{6}$/i.test(clean)) return parseInt(clean, 16);
  }
  return fallback;
}

/**
 * #1382: sky & translucent glass palette rendered cleanly behind Glitch's authentic wooden
 * `test_greenhouse_ceiling` rafters, shifting softly with the house sky / time-of-day:
 * daytime sky blue, warm dusk/dawn, and starry twilight/night. PURE.
 */
export function greenhouseSkyPalette(look = null, own = null) {
  const pal = clockSkyPalette(look);
  if (!own) return pal;
  // #1895: a sky of its own (a Bog apartment's, js/apartment.js APARTMENT.bog.glassSky): its colours by day in place of the
  // house's blue, the clock's sunset (whose look is made from them), then its own night as the stars come out.
  if (pal.phase === 'day') return { ...pal, top: own.top, mid: mixColour(own.top, own.bottom, 0.5), bot: own.bottom, glassTint: own.wash, starColor: own.star };
  const dark = Math.max(0, Math.min(1, ((Number(look?.stars) || 0) - 0.2) / 0.8));
  const [top, mid, bot] = [pal.top, pal.mid, pal.bot].map((c, i) => mixColour(c, own.night[i], dark));
  return { ...pal, top, mid, bot, glassTint: mixColour(pal.glassTint, own.wash, dark), starColor: own.star };
}

function clockSkyPalette(look) {
  if (typeof look === 'string') {
    const k = look.toLowerCase();
    if (k === 'night' || k === 'twilight') {
      return { phase: 'night', top: 0x101936, mid: 0x1c2b52, bot: 0x2c4070, glassTint: 0x8fb2e8, glassAlpha: 0.14, sheenColor: 0xcfe2ff, sheenAlpha: 0.16, stars: 0.9, clouds: 0 };
    }
    if (k === 'dusk' || k === 'dawn' || k === 'sunset') {
      return { phase: 'dusk', top: 0x5c72a6, mid: 0xb78899, bot: 0xf2b585, glassTint: 0xffe4cc, glassAlpha: 0.15, sheenColor: 0xfff0d8, sheenAlpha: 0.22, stars: 0.28, clouds: 0.22 };
    }
    return { phase: 'day', top: 0x6cbbe8, mid: 0x9bd6f6, bot: 0xcbeeff, glassTint: 0xdff5ff, glassAlpha: 0.16, sheenColor: 0xffffff, sheenAlpha: 0.26, stars: 0, clouds: 0.36 };
  }
  if (!look || look.day === true) {
    return { phase: 'day', top: 0x6cbbe8, mid: 0x9bd6f6, bot: 0xcbeeff, glassTint: 0xdff5ff, glassAlpha: 0.16, sheenColor: 0xffffff, sheenAlpha: 0.26, stars: 0, clouds: 0.36 };
  }
  const stars = Math.max(0, Math.min(1, Number(look.stars) || 0));
  const stops = Array.isArray(look.stops) ? look.stops : Array.isArray(look.sky) ? look.sky : [];
  if (stars >= 0.45) {
    return {
      phase: 'night',
      top: parseHexColor(stops[0], 0x101936),
      mid: parseHexColor(stops[1], 0x1c2b52),
      bot: parseHexColor(stops[2], 0x2c4070),
      glassTint: 0x8fb2e8,
      glassAlpha: 0.14,
      sheenColor: 0xcfe2ff,
      sheenAlpha: 0.16,
      stars,
      clouds: 0,
    };
  }
  return {
    phase: 'dusk',
    top: parseHexColor(stops[0], 0x5c72a6),
    mid: parseHexColor(stops[1], 0xb78899),
    bot: parseHexColor(stops[2], 0xf2b585),
    glassTint: 0xffe4cc,
    glassAlpha: 0.15,
    sheenColor: 0xfff0d8,
    sheenAlpha: 0.22,
    stars: Math.max(stars, 0.2),
    clouds: 0.22,
  };
}

/**
 * #1382: cached alpha-cutout textures of Glitch's authentic `test_greenhouse_ceiling` wooden rafters.
 * The original test webps fill the open panes with opaque flat beige (middle) or mint green (ends);
 * keying out ONLY those uniform bright pane pixels keeps 100% of the wooden rafters with smooth
 * anti-aliased edges so the translucent glass & outside sky show cleanly behind them.
 */
const greenhouseRafterCache = new Map();
function greenhouseRafterTexture(PIXI, srcTex, cacheKey) {
  if (!srcTex || typeof document === 'undefined') return srcTex;
  if (greenhouseRafterCache.has(cacheKey)) return greenhouseRafterCache.get(cacheKey);
  const src = srcTex?.source;
  const res = src?.resource;
  if (!res || !(res.width || src.pixelWidth || src.width)) return srcTex;
  try {
    const w = res.naturalWidth || res.width || src.pixelWidth || src.width;
    const h = res.naturalHeight || res.height || src.pixelHeight || src.height;
    const canvas = document.createElement('canvas');
    if (typeof canvas.getContext !== 'function') return srcTex;
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return srcTex;
    ctx.drawImage(res, 0, 0, w, h);
    const img = ctx.getImageData(0, 0, w, h);
    const d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      const r = d[i];
      const g = d[i + 1];
      const b = d[i + 2];
      const a = d[i + 3];
      if (!a) continue;
      // Wood rafters are dark warm olive-brown (lum < 142, b < 115); flat panes are pale beige (lum > 165) or mint (g > 160, b > 130).
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      const isMint = g > 152 && b > 118 && g - r > 12;
      if (lum >= 166 || (isMint && g >= 168)) {
        d[i + 3] = 0;
      } else if (lum > 142 || isMint) {
        const t = isMint
          ? Math.max(0, Math.min(1, (g - 152) / 18))
          : Math.max(0, Math.min(1, (lum - 142) / 24));
        d[i + 3] = Math.round(a * (1 - t));
      }
    }
    ctx.putImageData(img, 0, 0);
    const out = PIXI.Texture.from(canvas);
    greenhouseRafterCache.set(cacheKey, out);
    return out;
  } catch {
    return srcTex;
  }
}

/** #1382: draw translucent greenhouse glass panes, time-of-day sky tint, stars/clouds, and diagonal sheen into `g`. */
function paintGreenhouseCeilingSky(g, rect, look = null, own = null) {
  if (!g || g.destroyed || !rect) return;
  g.clear();
  const { x, y, w, h } = rect;
  const pal = greenhouseSkyPalette(look, own);
  // 1. Soft 3-band sky gradient across the open skylight height.
  const bands = [
    { frac: 0, dh: 0.36, color: pal.top },
    { frac: 0.34, dh: 0.36, color: pal.mid },
    { frac: 0.68, dh: 0.34, color: pal.bot },
  ];
  for (const b of bands) {
    g.rect(x, y + h * b.frac, w, Math.ceil(h * b.dh)).fill({ color: b.color, alpha: 1 });
  }
  // 2. Soft sunlit cloud wisps in daytime / dusk.
  if (pal.clouds > 0) {
    for (let cx = x + 48; cx < x + w - 24; cx += 190) {
      g.ellipse(cx, y + h * 0.42, 42, 10).fill({ color: 0xffffff, alpha: pal.clouds * 0.65 });
      g.ellipse(cx + 26, y + h * 0.36, 28, 8).fill({ color: 0xffffff, alpha: pal.clouds * 0.55 });
    }
  }
  // 3. Delicate pinpoint stars during twilight / night.
  if (pal.stars > 0) {
    for (let sx = x + 18, idx = 0; sx < x + w - 12; sx += 29, idx += 1) {
      const sy = y + 8 + ((idx * 17) % Math.max(12, Math.floor(h - 18)));
      const r = idx % 3 === 0 ? 1.4 : 0.9;
      g.circle(sx, sy, r).fill({ color: pal.starColor ?? 0xf4f8ff, alpha: pal.stars * (idx % 2 === 0 ? 0.85 : 0.55) });
    }
  }
  // 4. Translucent conservatory glass wash.
  g.rect(x, y, w, h).fill({ color: pal.glassTint, alpha: pal.glassAlpha });
  // 5. Crisp subtle diagonal glass sheen streaks across each 150px bay.
  const padY = 5;
  const sheenH = Math.max(12, h - padY * 2);
  for (let bx = x; bx < x + w; bx += SEGMENT_W) {
    const x1 = bx + 20;
    const x2 = bx + 54;
    const x3 = bx + 92;
    g.poly([x1 + 14, y + padY, x1 + 32, y + padY, x1 + 10, y + padY + sheenH, x1 - 8, y + padY + sheenH])
      .fill({ color: pal.sheenColor, alpha: pal.sheenAlpha });
    g.poly([x2 + 12, y + padY, x2 + 20, y + padY, x2 - 2, y + padY + sheenH, x2 - 10, y + padY + sheenH])
      .fill({ color: pal.sheenColor, alpha: pal.sheenAlpha * 0.65 });
    g.poly([x3 + 14, y + padY, x3 + 28, y + padY, x3 + 6, y + padY + sheenH, x3 - 8, y + padY + sheenH])
      .fill({ color: pal.sheenColor, alpha: pal.sheenAlpha * 0.5 });
  }
  // 6. Subtle top glass-pane highlight edge under the upper wooden beam.
  g.rect(x, y + 6, w, 2).fill({ color: pal.sheenColor, alpha: pal.sheenAlpha * 0.6 });
}

function greenhouseGlassEnabled(engine) {
  return (typeof engine?.param === 'function' ? engine.param('greenhouseglass') : null) !== '0';
}

function pieceSprite(engine, row, hires) {
  const { PIXI } = engine;
  const rawUrl = pieceUrl(row.piece, hires);
  const tex = textureFromUrl(rawUrl);
  if (row.tile) {
    // The cross-section frame is a 1500 / 1200 px strip the source repeats (and lets
    // overhang past the house); here it is repeated and clipped to the house.
    const strip = new PIXI.Container();
    for (let x = 0; x < row.w; x += row.tile) {
      const spr = new PIXI.Sprite(tex);
      spr.width = row.tile;
      spr.height = row.h;
      spr.x = row.x + x;
      spr.y = row.y;
      strip.addChild(spr);
    }
    if (row.w % row.tile) {
      const clip = new PIXI.Graphics().rect(row.x, row.y, row.w, row.h).fill(0xffffff);
      strip.addChild(clip);
      strip.mask = clip;
    }
    return strip;
  }
  const spr = new PIXI.Sprite(tex);
  if (isGreenhouseCeiling(row.piece) && greenhouseGlassEnabled(engine)) {
    const cacheKey = `${row.piece}:${hires ? '3x' : '2x'}`;
    const applyCutout = () => {
      if (spr.destroyed) return;
      const cut = greenhouseRafterTexture(PIXI, tex, cacheKey);
      if (cut && cut !== spr.texture) {
        spr.texture = cut;
        spr.width = row.w;
        spr.height = row.h;
        if (row.flip) spr.scale.x = -Math.abs(spr.scale.x);
      }
    };
    if (isLoaded(tex)) applyCutout();
    else onLoaded(tex, applyCutout);
  }
  spr.width = row.w;
  spr.height = row.h;
  if (row.flip) spr.scale.x *= -1;
  spr.x = row.flip ? row.x + row.w : row.x;
  spr.y = row.y;
  return spr;
}

/**
 * The room from Tiny Speck's pieces (js/home-wallpaper.js roomPieces): floor and ceiling
 * tiles, wallpaper per segment with its end caps, wall / floor / ceiling shadows, the groddle
 * (or tower) cross-section frame, the attic over the top floor (#762: over a lower floor, the floor
 * above's floor tiles) and the basement. Outside the house, a dark timber wall
 * covers what the camera can see past the end frames.
 */
/** The dark timber wall outside the house (drawRoomShell) and its boards. */
const HOME_OUTSIDE_FILL = 0x2a2019;
const HOME_OUTSIDE_BOARD = 0x221a14;
/**
 * G863 (#422): the band an upright phone leaves above a short room (game.js syncLocationViewHeight
 * --stage-sky) takes the timber wall's colour on a floor with no yard (Tower floors, the house's upper
 * floors), not the page's sky blue; the ground floor's yard keeps its sky.
 */
export const HOME_OUTSIDE_SKY = `#${HOME_OUTSIDE_FILL.toString(16).padStart(6, '0')}`;
/** #826: the plain dark ceiling over a Tower's top floor (the attic's darkest boards), and how far up it runs. */
export const TOWER_CAP_FILL = 0x211b15;
const TOWER_CAP_REACH = 2000;

/**
 * #762: the decor of the house floor over `state` (`fs` the floors, `ground` the ground floor's decor),
 * or null when `state` is the top floor (or not a house floor): Glitch built one attic, over the top
 * floor (inc_homes.js homes_rebuild_rooms 588-590: homes_rebuild_attic over bounds[bounds.length-1]),
 * and adding a floor (homes_add_floor_at 189-217) put the new floor where the attic was. PURE.
 */
export function floorAbove(fs, ground, state) {
  const index = floorAboveIndex(fs, ground, state);
  return index ? floorDecor(fs, ground, index) || null : null;
}

/** #808: the index of the house floor over `state` (1 or 2), or 0 when there is none (floorAbove). PURE. */
export function floorAboveIndex(fs, ground, state) {
  if (!fs || !state || state.layout === 'tower') return 0;
  const index = state === ground ? 0 : (Array.isArray(fs.upper) ? fs.upper.indexOf(state) + 1 : 0);
  if (!index && state !== ground) return 0;
  return floorDecor(fs, ground, index + 1) ? index + 1 : 0;
}

/**
 * #826: the index of the Tower floor drawn over Tower floor `floor` (`tower` the Tower's state), or -1
 * when none is: the top floor, and the floor under construction and the one under it, which stay
 * under a plain dark ceiling until the new floor is built (Austin's ruling, 2026-11-30). PURE.
 */
export function towerFloorAboveIndex(tower, floor) {
  const built = Math.floor(Number(tower?.floors) || 0);
  if (!tower?.built || !Number.isInteger(floor) || floor < 0) return -1;
  return floor + 1 < built ? floor + 1 : -1;
}

/**
 * #1081: the house style whose roof top a one-floor house's room wears (js/house-roof-top.js): the house its
 * street shows, its owner's or (a visit: the visit's homeContext) the owner's; null for a Quarter lot's house,
 * which keeps the attic's beam frame. A picked lot house is in homeContext `lotHouse`, a visited one in `house`.
 */
function roofTopOf(engine) {
  return roofTopStyle(houseOnShow(engine));
}

/** The house whose rooms are on show: your own as its street shows it, or (a visit) the owner's. */
function houseOnShow(engine) {
  const ctx = engine?.homeContext?.() || {};
  return ctx.lotHouse ? shownOwnHouse(engine) : houseOf(ctx.house || ctx.style || 'meadow');
}

/** The room drawRoomShell draws for `opts` (its pieces and bounds). */
function shellRoom(opts = {}, engine = null) {
  // BUILDER: a swatch preview draws the room as it would look (HandOfDecorator startPreviewingSwatch).
  // #762: the attic only over the top floor (floorAbove, by the floor shown: a preview is a copy of it).
  // #826: a Tower floor's scene names the floor over it (`towerAbove`: its decor, or null under the dark ceiling).
  const tower = opts.towerAbove !== undefined;
  return roomPieces(opts.preview || decor, {
    floorY: INTERIOR.floorY,
    construction: Boolean(opts.construction),
    leftOpen: Boolean(opts.yard),
    above: tower ? opts.towerAbove?.state || null : floorAbove(floors, houseDecor, decor),
    cap: tower && !opts.towerAbove,
    roof: roofTopOf(engine),
    roofWalk: opts.roofWalk === true,
  });
}

/** The textures of the room's pieces for `opts`, asked for (so they start loading). */
function shellTextures(engine, opts = {}) {
  const hires = wantsHiresPieces(engine);
  return shellRoom(opts, engine).pieces.map((row) => textureFromUrl(pieceUrl(row.piece, hires)));
}

/**
 * #813 (1): a new wallpaper, floor or ceiling pattern swaps in when its pieces have loaded. drawRoomShell
 * throws the room's sprites away and makes new ones, and a piece not loaded yet draws nothing, so on a
 * phone (no hover preview had loaded them) the yard showed through the wall until the files came. The old
 * room stays until then. `texturesFor(preview)` the room's textures, `draw(preview)` rebuilds it; a newer
 * redraw replaces one still waiting, and a preview (hover, its own pieces) draws at once as before.
 */
export function roomRedraw(texturesFor, draw, { loaded = isLoaded, wait = whenLoaded, alive = () => true } = {}) {
  let seq = 0;
  // #913: `drawn` runs once the pattern really is on the wall (now, or when its pieces land).
  return (preview = null, { drawn = null } = {}) => {
    const mine = ++seq;
    const pending = preview ? [] : texturesFor(preview).filter((t) => !loaded(t));
    if (!pending.length) {
      draw(preview);
      drawn?.();
      return true;
    }
    Promise.allSettled(pending.map((t) => wait(t))).then(() => {
      if (mine !== seq || !alive()) return;
      draw(preview);
      drawn?.();
    });
    return false;
  };
}

function drawRoomShell(engine, container, opts = {}) {
  const { PIXI } = engine;
  container.removeChildren().forEach((child) => child.destroy({ children: true }));
  const room = shellRoom(opts, engine);
  const width = room.width;
  const top = room.top - 200;
  const bottom = room.bottom + 200;
  const outside = new PIXI.Graphics();
  const OUTSIDE_W = 640;
  // With the back yard, the left side is the yard itself (interiorBackground draws it).
  // #1081: over a one-floor house's roof the yard's sky (pinned to the view) shows: the timber past its
  // right end stops at the attic's top.
  const wallTopY = Number.isFinite(room.roofY) ? room.top : top;
  for (const [x0, x1] of opts.yard ? [[width, width + OUTSIDE_W]] : [[-OUTSIDE_W, 0], [width, width + OUTSIDE_W]]) {
    outside.rect(x0, wallTopY, x1 - x0, bottom - wallTopY).fill(HOME_OUTSIDE_FILL);
    for (let x = x0; x < x1; x += 46) outside.rect(x, wallTopY, 4, bottom - wallTopY).fill(HOME_OUTSIDE_BOARD);
  }
  outside.rect(0, room.bottom, width, 200).fill(0x3b2a1e);
  // #826, ours (Austin's ruling): over a Tower's top floor (and a floor going up) a plain dark ceiling, never the sky,
  // as far up as a camera can look. Glitch's Tower location ended at the top frame (tower.js attic_h 0).
  if (room.cap) {
    const capTop = Math.min(top, room.cap.bottom - TOWER_CAP_REACH);
    outside.rect(-OUTSIDE_W, capTop, OUTSIDE_W, top - capTop).fill(HOME_OUTSIDE_FILL);
    outside.rect(width, capTop, OUTSIDE_W, top - capTop).fill(HOME_OUTSIDE_FILL);
    outside.rect(room.cap.x, capTop, room.cap.w, room.cap.bottom - capTop).fill(TOWER_CAP_FILL);
  }
  container.addChild(outside);
  const hires = wantsHiresPieces(engine);
  // #508: a room with a clip box (the Tower's floors) draws its pieces inside it, never over the
  // timber wall past its ends (home-wallpaper.js towerPieces).
  // #1150: keep the room's pieces in their own container (separate from outside timber and lamp glow pools)
  // so homes at night can mask room darkness with the room art's own alpha.
  const piecesHost = new PIXI.Container();
  piecesHost.label = 'room-pieces';
  // #1382: when test_greenhouse_ceiling is applied, render translucent glass panes + sky/day-night tint
  // cleanly behind Glitch's authentic wooden rafters!
  const ghTiles = greenhouseGlassEnabled(engine)
    ? room.pieces.filter((row) => row.target === 'ceiling' && isGreenhouseCeiling(row.piece))
    : [];
  container.greenhouseSky = null;
  if (ghTiles.length) {
    const x0g = Math.min(...ghTiles.map((r) => r.x));
    const y0g = Math.min(...ghTiles.map((r) => r.y));
    const x1g = Math.max(...ghTiles.map((r) => r.x + r.w));
    const y1g = Math.max(...ghTiles.map((r) => r.y + r.h));
    const ghRect = { x: x0g, y: y0g, w: x1g - x0g, h: y1g - y0g };
    const ghSky = new PIXI.Graphics();
    ghSky.label = 'greenhouse-ceiling-sky';
    ghSky.eventMode = 'none';
    paintGreenhouseCeilingSky(ghSky, ghRect, opts.skyLook ?? null);
    piecesHost.addChild(ghSky);
    container.greenhouseSky = { graphics: ghSky, rect: ghRect };
  }
  const roofTops = [];
  for (const row of room.pieces) {
    // Keep greenhouse glass bright and luminous rather than dimmed by opaque corner ceiling shadows.
    if (ghTiles.length && row.piece === 'ceiling_shadow_left') continue;
    const piece = pieceSprite(engine, row, hires);
    piecesHost.addChild(piece);
    if (row.layer === 'roof') roofTops.push([piece, row]);
    // I604: the moon painted on the Dark Uralia Wallpaper glows at night.
    lightMoon(PIXI, piece, row.piece);
  }
  if (room.clip) {
    const clip = new PIXI.Graphics().rect(room.clip.x, top, room.clip.w, bottom - top).fill(0xffffff);
    piecesHost.addChild(clip);
    piecesHost.mask = clip;
  }
  container.addChild(piecesHost);
  container.pieces = piecesHost;

  // Warm light: glow pools under every lamp
  const light = new PIXI.Container();
  const glow = glowTexture(PIXI);
  const pool = (x, y, rx, ry, alpha) => {
    const spr = new PIXI.Sprite(glow);
    spr.anchor.set(0.5);
    spr.x = x;
    spr.y = y;
    spr.width = rx * 2;
    spr.height = ry * 2;
    spr.alpha = alpha;
    spr.blendMode = 'add';
    light.addChild(spr);
  };
  const { floorY } = INTERIOR;
  for (const item of decor.placed) {
    if (!/lamp/.test(item.classTsid)) continue;
    const { w, h } = furnitureSize(item.classTsid, item.upgradeId);
    if (item.slot === 'ceiling') {
      pool(item.x, item.y + h + 30, w * 1.5, 90, 0.32);
      pool(item.x, floorY + 12, w * 1.6, 16, 0.4);
    } else {
      const y0 = item.slot === 'wall' ? item.y - h * 0.7 : item.y - h * 0.82;
      pool(item.x, y0, w * 1.4 + 46, h * 0.5 + 40, 0.38);
    }
  }
  container.addChild(light);
  // I766 (js/home-front.js): the chimney on the roof smokes as the one on the street does. `owner`: a visit's.
  for (const [piece, row] of roofTops) dressRoofTop(PIXI, container, piece, row, opts.owner === undefined ? { own: true } : { owner: opts.owner });
  container.room = room;
  return room;
}

let glowTex = null;
function glowTexture(PIXI) {
  if (glowTex) return glowTex;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const grad = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, 'rgba(255,226,160,0.55)');
  grad.addColorStop(0.45, 'rgba(255,214,140,0.22)');
  grad.addColorStop(1, 'rgba(255,210,130,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  glowTex = PIXI.Texture.from(canvas);
  return glowTex;
}

/**
 * PURE: the house's lines in world px, `room` its pieces (home-wallpaper.js roomPieces), `x0` where
 * the room starts (the back yard's width) and `width` the scene's. homes_rebuild_floor left-open:
 * the yard, the ramp (x -20 at y 0 to x 56 on the floor), the floor; a Tower floor has the floor only.
 * #772: with `state` (the room's decor), each placed piece's plats too (home-decor.js
 * furniturePlatforms), as Glitch added them to the room (inc_geo.js geo_add_plats_from_item).
 */
export function housePlatforms(room, x0, width, state = null) {
  const lines = room?.leftOpen
    ? [
      { id: 'home-yard', x1: 0, y1: room.groundY, x2: x0 + room.rampX, y2: room.groundY, pc_perm: -1 },
      { id: 'home-yard-ramp', x1: x0 + room.rampX, y1: room.groundY, x2: x0 + room.floorStart, y2: GROUND_Y, pc_perm: -1 },
      { id: 'home-floor', x1: x0 + room.floorStart, y1: GROUND_Y, x2: width, y2: GROUND_Y, pc_perm: -1 },
    ]
    : [{ id: 'home-floor', x1: 0, y1: GROUND_Y, x2: width, y2: GROUND_Y, pc_perm: -1 }];
  lines.push(...shellLines(room, x0, width));
  return state ? lines.concat(furniturePlatforms(state, x0)) : lines;
}

/**
 * #762: the room's ceiling and the attic's floor, as Glitch sealed the attic after players got into it
 * in the May 2012 test houses. The ceiling plat (inc_homes.js homes_rebuild_floor 934-939; tower.js
 * 283-288) is platform_pc_perm 1: a rising head stops under it, levitating or jumping, from the floor or
 * from the top of the tallest shelf (furniture-plats-data.js lines stop FURNITURE_HEADROOM under it).
 * Its item perm 1 lets a stack let go over it fall through to what is under it. The attic's floor
 * (homes_rebuild_attic 1605-1611) is hard both ways: what the owner sets up there in Decoration Mode
 * rests on it. Glitch's one test for a verb on the attic's things was its 300 px reach (main.js doVerb
 * 2939-2967), so neither line stands between a player and them (js/reach.js `reachOpen`).
 * `shell`: a floor hole's fall cuts neither (home-floor-holes.js cutFloorLines). Both run to the room's
 * end (the remake's room has no end walls, so the head is never past an end). The ceiling starts 2 px
 * left of the house's outer wall: a head within 2 px of a line's end passes it (street-model.js
 * headCeiling's inset) and the wall holds a body 1 px off its face, where Glitch's 15 px head circle met
 * the line. Glitch's ceiling began at the frame post (x 8, ceiling_start, inc_homes.js 923) and its
 * attic floor capped the 8 px between post and outer wall; here the ceiling caps that corner too, and
 * the attic floor starts at the post: feet land on a line up to 4 px past its end (street-model.js
 * platformYAt), so from x 0 a player rising in the back yard beside the outer wall would have come down
 * standing on the attic floor's end.
 */
/** Where the attic's floor starts in the room (px): the frame post, past the 4 px a foot finds a line's end from. */
const ATTIC_FLOOR_START = 8;

export function shellLines(room, x0 = 0, width = 0) {
  const ceilingY = Number.isFinite(room?.ceilingY) ? room.ceilingY : INTERIOR.ceilingY;
  const out = [{ id: 'home-ceiling', x1: x0 - 2, y1: ceilingY, x2: width, y2: ceilingY, pc_perm: 1, pcPerm: 1, item_perm: 1, itemPerm: 1, shell: true, reachOpen: true }];
  if (Number.isFinite(room?.atticFloorY)) {
    out.push({ id: 'home-attic-floor', x1: x0 + ATTIC_FLOOR_START, y1: room.atticFloorY, x2: width, y2: room.atticFloorY, pc_perm: null, pcPerm: null, item_perm: null, itemPerm: null, shell: true, reachOpen: true });
  }
  // #1081 (ours, inventions house-roof-walk): a one-floor house's roof (home-wallpaper.js roofY), solid from the
  // top, marked `roof` (stargazing and the jump-off watch, js/rooftop.js). It starts ROOF_LINE_START past the
  // outer wall (x0): a foot leaves it 4 px past its end, already over the yard, and the wall stops at it.
  // #1136: `reachOpen` like the ceiling and attic floor under it and the tower and treehouse roofs
  // (home-tower.js, treehouse-quarter.js), so the attic's things stay in reach from the roof over them.
  if (Number.isFinite(room?.roofY)) {
    out.push({ id: 'home-roof', x1: x0 + ROOF_LINE_START, y1: room.roofY, x2: width, y2: room.roofY, pc_perm: -1, pcPerm: -1, roof: true, shell: true, reachOpen: true });
  }
  return out;
}

/** I745: how much lower than over the yard the land stands behind a taller house's roof (px), and the x its room's open air ends at (no yard beside it: past any foot). */
const ROOF_LAND_DROP = 460;
const ROOF_OUTSIDE_X = -200;

/** I745: true when floor `index` of the house on show (`floors`, its owner's or the visited) stands its own roof over it: the top floor of a taller house that is not flat-roofed. */
function floorRoofWalk(engine, index) {
  const count = floorCount(floors);
  return count > 1 && index === count - 1 && houseHasRoofWalk(houseOnShow(engine), count);
}

/** #1081: where the roof line starts past the outer wall (px). */
const ROOF_LINE_START = 2;

/**
 * #1081: how far over the scene's top (world y 0) the camera may rise in a one-floor house, so the feet on
 * the roof (y -16) stand well under the view's top with room for a jump (game.js cameraTopLimit adds the
 * phone's top bar to it). PURE.
 */
export const HOUSE_ROOF_CAMERA_REACH = 300;
export function houseRoofCameraReach(room) {
  if (!Number.isFinite(room?.roofY)) return 0;
  // A roof top (js/house-roof-top.js) stands its line higher than the beam frame's: the camera rises that much more.
  const frameRoofY = Number.isFinite(room.top) ? room.top + HOUSE_ROOF_INSET : room.roofY;
  return HOUSE_ROOF_CAMERA_REACH + Math.max(0, Math.round(frameRoofY - room.roofY));
}

/**
 * #1081: how high over the scene's top the feet may go in a one-floor house (the client's location top, which
 * stopped the feet, AvatarPhysicsHandler.as setAndBoundPositionOnSelf): a Glitch's height (110 px, game.js
 * CAMERA_PIN_HEADROOM) under the camera's reach, so a jump off the roof stays in view. 0 without a roof. PURE.
 */
export function houseRoofWalkTop(room) {
  const reach = houseRoofCameraReach(room);
  return reach > 0 ? -(reach - 110) : 0;
}

/** #1369: whether a room's left or right end wall uses the Group Hall / Library angled side wall. */
function endWallIsHall(room, state, side) {
  if (state) {
    const walls = Array.isArray(state.walls) && state.walls.length ? state.walls : state.wall ? [state.wall] : [];
    const key = side === 'left' ? walls[0] : walls[walls.length - 1];
    if (key) return Boolean(lookPiecePrefix('wall', key));
  }
  const seg = side === 'left' ? 0 : (room?.walls?.length ? room.walls.length - 1 : -1);
  if (seg < 0 || !Array.isArray(room?.pieces)) return false;
  return room.pieces.some((p) => p.layer === 'wall' && p.segment === seg && isHallPiece(p.piece));
}

/**
 * #762: the house's walls on its left-open end (screen space = world here: the scene's bounds start at
 * 0, 0), for barriersScreen: the outer wall at the house's left edge from over the way out up past the
 * attic (inc_homes.js 627-633), so nobody in the back yard goes over the house into its attic, and the
 * frame post's wall 8 px in up to the ceiling (1409-1415). #1369: also closes closed end walls
 * (innerLeft / innerRight / HALL_SIDE_WALL, mirroring #1271's apartmentWalls) so Group Hall Rooms,
 * Libraries, and visited homes/towers stop avatars cleanly inside the room. Hard both ways (pc_perm null).
 */
export function houseBarriers(room, x0 = 0, state = null) {
  const out = [];
  const ceilingY = Number.isFinite(room?.ceilingY) ? room.ceilingY : INTERIOR.ceilingY;
  const bottom = Number.isFinite(room?.bottom) ? room.bottom : INTERIOR.floorY + 100;
  if (room?.leftOpen && Number.isFinite(room.wallFoot) && Number.isFinite(room.wallTop)) {
    out.push(
      { id: 'home-outer-wall', x: x0, y: room.wallTop, h: room.wallFoot - room.wallTop, pc_perm: null, item_perm: null },
      { id: 'home-frame-wall', x: x0 + (Number(room.postX) || 0), y: ceilingY, h: room.wallFoot - ceilingY, pc_perm: null, item_perm: null },
    );
    // #1081: a roof top's closing feature (the Cottage's chimney, the Frog House's cupcake...) closes the roof's
    // right end at its face, from the roof into the roof's body and up past any jump (players stand on the roof,
    // never in the chimney).
  }
  const end = room?.roofTop?.end;
  if (Number.isFinite(end?.x) && Number.isFinite(room.roofY)) {
    const y = room.roofY - ROOF_END_WALL_H;
    out.push({ id: 'home-roof-end', x: x0 + end.x, y, h: room.roofY + ROOF_END_WALL_DEPTH - y, pc_perm: null, item_perm: null });
  }
  const hallInset = Math.ceil(HALL_SIDE_WALL.floorAtEnd / HALL_SIDE_WALL.slope) + 12;
  if (!room?.leftOpen && Number.isFinite(room?.innerLeft)) {
    const lx = endWallIsHall(room, state, 'left') ? hallInset : room.innerLeft;
    out.push({ id: 'home-left-wall', x: x0 + lx, y: ceilingY, h: bottom - ceilingY, pc_perm: null, item_perm: null });
  }
  if (Number.isFinite(room?.innerRight)) {
    const rx = endWallIsHall(room, state, 'right') && Number.isFinite(room?.width) ? room.width - hallInset : room.innerRight;
    out.push({ id: 'home-right-wall', x: x0 + rx, y: ceilingY, h: bottom - ceilingY, pc_perm: null, item_perm: null });
  }
  if (state) out.push(...furnitureBarriers(state, x0));
  return out;
}

/** #1081: the roof's end wall at a roof top's closing feature reaches this far over the roof line and into the roof's body (px). */
const ROOF_END_WALL_H = 400;
const ROOF_END_WALL_DEPTH = 10;

/**
 * #772: the room's furniture lines made again from `state` in the scene's own line list, in place
 * (the engine walks the same array: game.js streetPlatforms), as Glitch took a piece's plats out and
 * put them back on every drop, move, pickup, upgrade and flip. Returns the list.
 */
export function refreshFurnitureLines(lines, state, x0 = 0, y0 = 0, bogStyle = null) {
  if (!Array.isArray(lines)) return lines;
  const keep = lines.filter((line) => !isFurnitureLine(line));
  lines.length = 0;
  const next = furniturePlatforms(state, x0, bogStyle ? { bogStyle } : null);
  lines.push(...keep, ...(y0 ? next.map((l) => ({ ...l, y1: l.y1 + y0, y2: l.y2 + y0 })) : next));
  return lines;
}

/**
 * #1346: rebuild placed furniture vertical barriers (e.g. Floor Hurdle) in place on the scene's
 * barrier list so placing, moving, flipping, upgrading, or picking up a piece updates immediately.
 */
export function refreshFurnitureBarriers(barriers, state, x0 = 0, floorY = INTERIOR.floorY, y0 = 0, bogStyle = null) {
  if (!Array.isArray(barriers)) return barriers;
  const keep = barriers.filter((b) => !isFurnitureBarrier(b));
  barriers.length = 0;
  const next = furnitureBarriers(state, x0, floorY, bogStyle ? { bogStyle } : null);
  barriers.push(...keep, ...(y0 ? next.map((b) => ({ ...b, y: b.y + y0 })) : next));
  return barriers;
}

/**
 * R57 (#728): every saved stack in a house room, on a Tower floor, in the back yard or on the home
 * street settles onto what is under it when the place loads, as a stack always fell onto the plat
 * beneath it in the original (takeable.js takeable_drop 164-167; HandOfDecorator.as
 * calculateTargetPlatformLineForRegStackFromPt). A floor line moved between releases left rows
 * where the old floor was: set down Oct 27-30 74 px over the house's floor (floating), Oct 31-Nov 1
 * 60 px under it (in the soil band), and nothing set them back on the floor when it moved again.
 * - A stack on a piece (`on` naming a piece in `state`: a shelf, a table, a seat) is that piece's
 *   (home-decor.js settleStacks keeps it at the piece's surface): left alone.
 * - With `state` (the room's decor, `x0` its world x), a stack over a piece's surface falls onto
 *   that surface (stackSurfaceAt) and keeps the piece as `on`; one whose `on` names a piece no
 *   longer there falls like any other.
 * - Every other stack settles onto the lines (walk-surface.js settleStackY): down onto the line
 *   under it, or up onto the lowest one over it when it lies under every line.
 * - #764: a class with obey_physics false (js/item-floats-data.js: cubimals, furniture, machines,
 *   letter blocks) stays where it was set down, mid-air included, as in the original; only one lying
 *   under every line comes up onto the lowest one over it (walk-surface.js underFloorRestY).
 * Mutates the rows (y, and `on` for a piece landed on); returns how many moved.
 */
export function settleStacksOntoFloor(rows, platforms, state = null, x0 = 0, y0 = 0) {
  if (!Array.isArray(rows)) return 0;
  const pieces = state && Array.isArray(state.placed) ? new Set(state.placed.map((row) => row.id)) : null;
  const roomW = state ? interiorWidth(state) : 0;
  let moved = 0;
  for (const row of rows) {
    if (!row) continue;
    const x = Number(row.x);
    const y = Number(row.y);
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
    // Without the room's decor (a visit, a shared stack) a stack's piece is taken to be there.
    if (row.on != null && (!pieces || pieces.has(row.on))) continue;
    // I468 / #1413: a bag, Gift Box, or explicitly banded stack keeps its floor depth band height.
    if (row.on == null && isFloorBandStack(row, state ? { floorY: INTERIOR.floorY + y0, x0, roomW } : { floorY: INTERIOR.floorY + y0 }) && hasFloorLineAt(platforms, x, INTERIOR.floorY + y0)) {
      const band = cleanStackBand(row.band);
      if (band && band in PLAT_DEPTH) {
        const bandY = INTERIOR.floorY + y0 + PLAT_DEPTH[band];
        if (row.y !== bandY) {
          row.y = bandY;
          moved += 1;
        }
      }
      continue;
    }
    const lostPiece = row.on != null;
    if (floatsWhereDropped(row.classTsid) || row.float === true) {
      const up = underFloorRestY(platforms, x, y);
      if (up == null && !lostPiece) continue;
      if (up != null) row.y = Math.round(up);
      delete row.on;
      moved += 1;
      continue;
    }
    let rest = settleStackY(platforms, x, y);
    let on = null;
    // Falling, it lands on a piece's surface on its way down (a table top, a shelf's plank).
    const rx = x - x0;
    if (state && rest != null && rest - y > STACK_SINK_PX && rx >= 0 && rx <= roomW) {
      const hit = stackSurfaceAt(state, rx, y - y0, { give: STACK_SINK_PX });
      // #1140: furniture lines now hold items too, so `rest` may already be the piece's plat; snap onto `hit` and keep `on`.
      if (hit.on != null && hit.y + y0 <= rest + STACK_SINK_PX) {
        rest = hit.y + y0;
        on = hit.on;
      }
    }
    const ny = rest == null ? y : Math.round(rest);
    if (ny === y && on == null && !lostPiece) continue;
    row.y = ny;
    if (on != null) row.on = on;
    else delete row.on;
    moved += 1;
  }
  return moved;
}

/**
 * #846 PURE: the shared stacks on a floor nobody here stands on (the site's list: drops-mp-feature
 * homeShotDrops), as a whole-home picture draws them: copies, `dx` added to x (a house's ground floor
 * keeps x from the house's left end: the room's x0 there; any other floor its own), then settled onto
 * the floor's lines and pieces as the live room settles a stack the server sends (settleStacksOntoFloor:
 * the server keeps a drop 20 px over the dropper's feet, takeable.js 166-167). `room` (home-wallpaper.js
 * roomPieces) gives the house's lines; without it the floor line and the pieces' plats.
 */
export function shotGroundStacks(stacks, { decor = null, room = null, x0 = 0, dx = 0 } = {}) {
  if (!Array.isArray(stacks) || !stacks.length) return [];
  const rows = stacks.filter((s) => s && Number.isFinite(Number(s.x)) && Number.isFinite(Number(s.y))).map((s) => ({ ...s, x: Number(s.x) + (Number(dx) || 0), y: Number(s.y) }));
  const width = x0 + (decor ? interiorWidth(decor) : 0) + 400;
  const lines = room ? housePlatforms(room, x0, width, decor) : [{ id: 'home-floor', x1: 0, y1: GROUND_Y, x2: width, y2: GROUND_Y, pc_perm: -1 }, ...(decor ? furniturePlatforms(decor, x0) : [])];
  settleStacksOntoFloor(rows, lines, decor, x0);
  return rows;
}

/**
 * The house room. With `opts.yard` (the house, not a Tower floor) the back
 * yard comes first: the room starts at x0 = the yard's width, and the yard's
 * landscape (its style's look) fills x 0..x0 behind it.
 */
function interiorBackground(engine, opts = {}) {
  const { PIXI } = engine;
  const x0 = opts.yard ? houseX0() : 0;
  const width = x0 + interiorWidth(decor);
  const root = new PIXI.Container();
  const house = new PIXI.Container();
  const shell = new PIXI.Container();
  const marks = new PIXI.Graphics();
  house.x = x0;
  house.addChild(shell, marks);
  // The land and sky behind the house: its back yard's, or (I745) what is seen from its roof.
  let land = null;
  if (opts.yard) {
    root.sortableChildren = true;
    house.zIndex = 0;
    // YARDBUSH: the front fringe steps aside from the back yard's cultivations as the street's does.
    const moveNear = fringeMover(cultivationSpans(backCult, cultivationArtHalf), { minX: 0, maxX: x0, blocked: (x) => x > x0 - 90 });
    land = drawLandscape(engine, root, yardLook(shownYardStyle(engine)), `yard:${shownYardStyle(engine)}`, {
      width,
      groundY: BACK_YARD_GROUND_Y,
      lift: YARD_LIFT,
      // grass and plants stop short of the way into the house
      skipNear: (x) => x > x0 - 90,
      moveNear,
      // The yard runs left from the house: what stands in its field is counted from there.
      lot: { left: x0, right: null },
    });
  }
  // I745: over a taller house's roof stands the same sky and land as over its yard, set a storey lower.
  if (opts.roofWalk && !opts.yard) {
    root.sortableChildren = true;
    house.zIndex = 0;
    land = drawLandscape(engine, root, yardLook(shownYardStyle(engine)), `yard:${shownYardStyle(engine)}`, {
      width,
      groundY: BACK_YARD_GROUND_Y + ROOF_LAND_DROP,
      lift: YARD_LIFT,
      skipNear: () => true,
      lot: { left: 0, right: null },
    });
    // No yard beside this room: only what is over the roof line is outdoors (js/sky-clock.js homePlaceAt).
    root.outsideX = ROOF_OUTSIDE_X;
  }
  if (land) {
    root.updateParallax = (camX, camY, vpW, vpH, skyH = vpH) => land.update(camX, camY, vpW, skyH, vpH);
    // #749 at home: the back yard's sky follows the clock, seen from the yard or the room.
    root.skyGradient = land.skyGradient;
    root.setSkyLook = (look) => {
      const changed = land.setSkyLook(look);
      if (shell.greenhouseSky) paintGreenhouseCeilingSky(shell.greenhouseSky.graphics, shell.greenhouseSky.rect, look);
      return changed;
    };
    root.skyLookNow = land.skyLookNow;
    root.meteorLayer = land.meteorLayer;
    // The sun and moon (features/sky-orb-feature.js) over the back yard as over the home street (Austin 2026-12-13:
    // "back yards get the sun and moon too"), riding the yard style's farthest layer, seen from the room too as the
    // yard's sky is (behind the house: game.js skyOrbSky asks the scene, not the avatar's side of the door), and
    // never over a yard that paints its own moon (Uralia's: skyGradient.ownOrb).
    root.skyOrbLayer = land.skyOrbLayer;
  }
  // #749 at home: the house with its yard ('yard': the room from houseX on is indoors), or a Tower floor.
  root.homePlace = opts.yard || opts.roofWalk ? 'yard' : 'room';
  // CameraMan.as 127-136: HOME_TYPE_INTERIOR adds +70 to y_cam_offset inside the house (pc.x > 0).
  // Tower floors already set y_cam_offset 220 in physics (tower.js 487), so they never add it twice.
  if (opts.towerAbove === undefined && !opts.construction) root.homeInterior = true;
  const syncNight = () => {
    // #1150: mask the room's night darkness with the room art's own alpha when it opens onto the yard
    // (left_open doorway shows plain outdoor night, not the room-dark rectangle).
    root.nightInside = (opts.yard || opts.roofWalk) && shell.pieces ? { shapes: [shell.pieces] } : null;
  };
  if (!opts.yard && !opts.roofWalk) {
    let lastRoomSky = null;
    root.setSkyLook = (look) => {
      lastRoomSky = look || null;
      if (shell.greenhouseSky) paintGreenhouseCeilingSky(shell.greenhouseSky.graphics, shell.greenhouseSky.rect, lastRoomSky);
      return false;
    };
    root.skyLookNow = () => lastRoomSky;
  }
  root.addChild(house);
  root.room = drawRoomShell(engine, shell, { ...opts, skyLook: root.skyLookNow?.() || null });
  syncNight();
  // #808: what stands on the floor above, over its shell (upstairsLayer); the camera may rise to see it.
  // #826: on a Tower floor, the floor above's furniture and elevator (towerUpstairsLayer).
  const upstairs = opts.towerAbove ? towerUpstairsLayer(engine, root.room, opts.towerAbove) : opts.upstairs ? upstairsLayer(engine, root.room, opts.upstairs) : null;
  if (upstairs) {
    house.addChildAt(upstairs, house.children.indexOf(shell) + 1);
    root.upstairs = upstairs;
    root.cameraTopReach = Math.max(0, -Math.floor(root.room.top));
  } else if (houseRoofCameraReach(root.room) > 0) {
    // #1081: a one-floor house's roof: the camera may rise over it (the yard's sky is up there), and feet
    // stand over the scene's top (game.js sceneWorldTop, stepAvatar worldT).
    root.cameraTopReach = houseRoofCameraReach(root.room);
    root.worldTop = houseRoofWalkTop(root.room);
  }
  // QA: the floor drawn over this one and how many things stand on it ('' when none).
  if ((opts.upstairs || opts.towerAbove !== undefined) && typeof engine.setData === 'function') engine.setData('homeUpstairs', upstairs ? `${opts.towerAbove ? 'tower' : ''}${upstairs.upstairsFloor}:${upstairs.children.length}` : '');
  // #826: QA, the plain dark ceiling over a Tower's top floor.
  if (opts.towerAbove !== undefined && typeof engine.setData === 'function') engine.setData('homeTowerCap', root.room.cap ? '1' : '0');
  root.shell = shell;
  root.marks = marks;
  root.house = house;
  root.houseX = x0;
  root.yardStyle = opts.yard ? shownYardStyle(engine) : null;
  if (!opts.yard && !opts.roofWalk) root.skyTop = HOME_OUTSIDE_SKY;
  root.worldH = root.room.bottom;
  // SKY FILL (js/location-view.js PHONE_HOME_MIN_VIEW_W): on an upright phone the house and a Tower
  // floor magnify a little more than other short scenes, up to the strip at the screen's top.
  root.phoneMinViewW = PHONE_HOME_MIN_VIEW_W;
  const { room } = root;
  // The floor is solid from the top (inc_homes.js homes_rebuild_floor 928-933: platform_pc_perm -1).
  // pc_perm 1 is an underside (street-model.js isStandable): with it the avatar stood on the yard's
  // line 60 px under the room's floor, and that floor then lay between the avatar and everything set
  // on a shelf or a table, so a click on it said "Could not get close enough :(" (Austin 2026-11-01).
  root.platformsScreen = housePlatforms(room, x0, width, decor);
  // #762: the walls that keep the back yard out of the attic (game.js puts them on the scene's street),
  // plus #1346 placed furniture barriers (e.g. Floor Hurdle).
  root.barriers = houseBarriers(room, x0, decor);
  // #813 (1): a committed pattern swaps in once its pieces have loaded (roomRedraw).
  root.redraw = roomRedraw(
    () => shellTextures(engine, opts),
    (preview) => {
      const curLook = root.skyLookNow?.() || null;
      root.room = drawRoomShell(engine, shell, preview ? { ...opts, preview, skyLook: curLook } : { ...opts, skyLook: curLook });
      syncNight();
      drawStampMarks(engine);
    },
    { alive: () => !shell.destroyed },
  );
  return root;
}

/**
 * Report #808 (Austin's ruling, 2026-11-29): from a lower floor of a house, the floor above as Glitch
 * showed it. In Glitch the house was one tall location with its floors a storey apart
 * (locations/inc_homes.js homes_get_floor_bounds 373-400), so whatever stood on the floor above (its
 * rugs, a Shortcut to Urth, its Doors, machines and stacks) was on screen from below whenever the
 * camera reached it. Here each floor is a room of its own (js/home-floors.js), whose shell already
 * draws the floor above's walls and boards (home-wallpaper.js roomPieces `above`, #762); this draws
 * what stands on that floor, one storey (`room.pitch`) up in this room, as the whole-house picture
 * draws a floor nobody stands on (floorShotContainer): its furniture in order, its Doors in their art,
 * and, at your own home (`kind` 'own'), the stacks, machines and Crafty Bot the save keeps there.
 * Drawn once with the room (the sprites stay; nothing is rebuilt each frame) and never a target: a
 * click from below reaches nothing up there. Players upstairs are in a place of their own online
 * (HOUSE_<id>_<floor>), whose positions this page is not sent, so they are not drawn.
 * Returns null when there is no floor above (the top floor, a Tower floor).
 */
function upstairsLayer(engine, room, kind = 'own') {
  const index = floorAboveIndex(floors, houseDecor, decor);
  const state = index ? floorDecor(floors, houseDecor, index) : null;
  if (!state || !Number.isFinite(room?.pitch)) return null;
  const layer = floorShotContainer(engine, { floorDecor: state, x0: 0, houseFloor: index, dropTsid: `${HOUSE_FLOOR_DROP_PREFIX}${index}`, shell: false, kept: kind === 'own' });
  layer.y = -room.pitch;
  layer.label = 'home-upstairs';
  layer.eventMode = 'none';
  layer.interactiveChildren = false;
  layer.upstairsFloor = index;
  return layer;
}

/**
 * #826: from a Tower floor, what stands on the built floor over it (`above`: { index, state, kind }),
 * one storey up, as upstairsLayer does for a house (#808): its furniture, its elevator and, at your
 * own Tower (`kind` 'own'), the stacks and machines the save keeps there. Never a target.
 */
function towerUpstairsLayer(engine, room, above) {
  if (!above?.state || !Number.isFinite(room?.pitch) || !Number.isInteger(above.index)) return null;
  const own = above.kind === 'own';
  const layer = floorShotContainer(engine, { floorDecor: above.state, x0: 0, towerFloor: above.index, dropTsid: own ? towerDropTsid(above.index) : '', shell: false, kept: own });
  layer.y = -room.pitch;
  layer.label = 'home-upstairs';
  layer.eventMode = 'none';
  layer.interactiveChildren = false;
  layer.upstairsFloor = above.index;
  return layer;
}

/**
 * QA once: &homeyardstyle=<GSJS interior key> sets the yard style, free.
 */
function qaYardStyle(engine) {
  if (yardStyleDemoDone) return;
  const key = String(engine.param?.('homeyardstyle') || '');
  if (!key) return;
  yardStyleDemoDone = true;
  if (YARD_STYLE_BY_KEY[key]?.built) yardStyle = key;
}

/**
 * Once per change of the house's world x (a back-yard expansion, or a save
 * from before the back yard): the stacks dropped indoors move with the room.
 */
function syncHouseShift(engine) {
  const now = houseX0();
  if (savedHouseX == null) {
    savedHouseX = now;
    return;
  }
  if (savedHouseX === now) return;
  const dx = now - savedHouseX;
  savedHouseX = now;
  shiftShownRoom(engine, 'interior', dx);
}

/**
 * G226: everything kept in a home room's world x moves by `dx`: the stacks
 * dropped there, Animal Husbandry's piles, animals, sticks and machines there, and
 * (through the `homeRoomShifted` query) a Craftybot standing there. In the
 * source the house sits at x 0 of both locations and a yard expansion only
 * moves the left edge (inc_homes.js homes_yard_rebuild 2309-2335 sets
 * new_dims.l, homes_resize_main_layer 2210 keeps middleground items where they
 * are), so things keep their place beside the house.
 */
function shiftShownRoom(engine, room, dx) {
  if (!dx) return 0;
  const tsid = room === 'interior' ? HOME_INTERIOR_TSID : HOME_STREET_TSID;
  let moved = shiftInteriorRows(ownGroundRows(engine, tsid), dx);
  // The house's herd too (its back yard's animals, sticks and machines: Remote Herdkeeping works there, Austin
  // 2026-11-28); shiftHusbandryRows moves only the ground floor's rows (an upper floor's start at its own 0).
  moved += shiftHusbandryRows(engine.streetSlot?.('animal-husbandry', tsid), dx);
  // Features answer null so every one of them hears it.
  engine.query?.('homeRoomShifted', room, dx, engine);
  engine.save?.();
  return moved;
}

/**
 * G232: the house's stacks stay where you can walk. A save from before the
 * back yard kept the house's stacks and those dropped on Tower floors (G231:
 * they stay in the house) at house x 0; the yard's width then moved them
 * all right, and a Tower floor is 128 px wider than the house (1178 / 1050),
 * so a Tower stack near its right end landed past the house's right wall,
 * out of reach. Any such stack is set down just inside the wall (or the
 * yard's left end). STACK_WALL_MARGIN keeps it within the player's reach
 * of keepInsideWalls' last step.
 */
const STACK_WALL_MARGIN = 36;
function keepStacksInHouse(engine) {
  const rows = ownGroundRows(engine, HOME_INTERIOR_TSID);
  if (!rows.length) return 0;
  const hi = houseX0() + interiorWidth(houseDecor) - INTERIOR.endCapW - STACK_WALL_MARGIN;
  const moved = clampRowsX(rows, STACK_WALL_MARGIN, hi);
  if (moved) engine.save?.();
  return moved;
}

/**
 * Once per change of the house's x on the home street (an expansion to the
 * left): the street's stacks, piles and Craftybot move with it. A save from
 * before G226 starts from the house where it is now.
 */
function syncStreetShift(engine) {
  const now = homeStreetLayout(cult).houseX;
  if (savedStreetHouseX == null || savedStreetHouseX === now) {
    savedStreetHouseX = now;
    return;
  }
  const dx = now - savedStreetHouseX;
  savedStreetHouseX = now;
  shiftShownRoom(engine, 'street', dx);
}

/** inc_homes.js door_pos: 84 px in from the right end, on the end wall. */
function interiorDoorX() {
  return interiorWidth(decor) - 84;
}

function spawnInteriorTargets(engine) {
  const { PIXI } = engine;
  // home_groddle.swf door_asset_entry_basic, 75 x 236 on the right end wall.
  const spec = scene?.background?.room?.door || { piece: 'door_asset_entry_basic', x: interiorDoorX(), y: GROUND_Y + 18, w: 75, h: 236 };
  const door = new PIXI.Sprite(textureFromUrl(pieceUrl(spec.piece, wantsHiresPieces(engine))));
  anchorBottomCentre(door, 'deco');
  door.width = spec.w;
  door.height = spec.h;
  door.x = roomX0() + spec.x;
  door.y = spec.y;
  door.zIndex = 8;
  engine.entityLayer.addChild(door);
  const target = engine.register({
    classId: 'home_door',
    label: 'Front Door',
    subtitle: 'Back to your home street and mailbox',
    sprite: door,
    state: { room: 'interior' },
  });
  rockTarget = roomX0() > 0 ? spawnRock(engine, roomX0() + YARD_ROCK.dx, BACK_YARD_GROUND_Y, 'yard') : null;
  yardEngine = engine;
  return { door: target };
}

// ---------------------------------------------------------------------------
// The Magic Rock in the back yard (G226, items/magic_rock.js)
// ---------------------------------------------------------------------------

/**
 * inc_homes.js homes_demo_backyard 2349-2358: apiPutItemIntoPosition(rock,
 * -29, -155), only_visible_to the owner. x is beside the house's open left
 * end (the house starts at x 0, the ramp's foot is at -20). The home street's
 * rock (homes_demo_frontyard 2470) and the new player's (newxp_house_exterior.js
 * 45) are put at y -144, and the remake stands both on the ground
 * (home-tower-feature spawnRock, newxp-feature makeNpc), so this one stands
 * on the yard ground too (its -155 is 11 px higher than theirs).
 * Art: the item's own CC0 frames (magic_rock make_config book 'orangeBook':
 * magic_rock_book_orangeBook read, OGA extracted_newxp), as the street's rock.
 */
const YARD_ROCK = Object.freeze({ dx: -29 });
/**
 * G231: inc_homes.js homes_demo_frontyard 2469-2471 puts the home street's
 * rock at (221, -144), only_visible_to the owner, right of the door (the
 * house at x 0, as in the yard). It is the street's one Magic Rock: the same
 * item offers build_a_tower (magic_rock.js onCreate setAvailableQuests 773-781)
 * through its talk to, so the Tower's talk to (home-tower-feature rockTalk)
 * joins its home verbs here. During the new player's tour the tutorial's own
 * rock stands in for it (newxp-feature homeRockHeld): in the source the
 * newxp home's rock is that same item with every home verb hidden
 * (magic_rock.js `if (this.container.is_newxp) return {state: null}`).
 */
const STREET_ROCK = Object.freeze({ dx: 221 });
const ROCK_SHEET = Object.freeze({ file: 'assets/sprites/newxp/rock_read.webp', cols: 9, rows: 2, count: 18, cellW: 75, cropY: 262, cropH: 74, footX: 27, footY: 329 });

function spawnRock(engine, x, groundY, room) {
  const { PIXI } = engine;
  const anim = new PIXI.AnimatedSprite([PIXI.Texture.EMPTY]);
  // The read frames are 75 x 348 cells; every frame's rock lies in x 6-48, y 275-329.
  // Only that band is cut out, so the hover box and its label hug the rock.
  anim.anchor.set(ROCK_SHEET.footX / ROCK_SHEET.cellW, (ROCK_SHEET.footY - ROCK_SHEET.cropY) / ROCK_SHEET.cropH);
  anim.animationSpeed = 0.18;
  const base = sourceFromUrl(ROCK_SHEET.file);
  const apply = () => {
    if (anim.destroyed) return;
    const fw = base.width / ROCK_SHEET.cols;
    const fh = base.height / ROCK_SHEET.rows;
    const frames = [];
    for (let i = 0; i < ROCK_SHEET.count; i += 1) {
      const k = fw / ROCK_SHEET.cellW;
      frames.push(frameTexture(base, new PIXI.Rectangle((i % ROCK_SHEET.cols) * fw, Math.floor(i / ROCK_SHEET.cols) * fh + ROCK_SHEET.cropY * k, fw, ROCK_SHEET.cropH * k)));
    }
    anim.textures = frames;
    anim.play();
  };
  if (isLoaded(base)) apply();
  else onLoaded(base, apply);
  const box = new PIXI.Container();
  box.addChild(anim);
  box.x = Math.round(x);
  box.y = groundY + 4;
  box.zIndex = 28;
  engine.entityLayer.addChild(box);
  return engine.register({
    classId: 'magic_rock',
    featureId: HOMES_FEATURE_ID,
    label: 'Magic Rock',
    subtitle: rockSubtitle(engine, room),
    sprite: box,
    state: { room },
  });
}

/** The live rock target of the room being shown (yard or street), or null. */
function liveRock() {
  return rockTarget?.sprite && !rockTarget.sprite.destroyed ? rockTarget : null;
}

/** The rock's hover line: on the street the Tower quest's, else where it stands. */
function rockSubtitle(engine, room) {
  if (room === 'yard') return 'Your yard';
  return towerApi.rockSubtitle?.(engine) || 'Your home street';
}

/**
 * G232: the rock's subtitle follows the Tower offer while you stand there
 * (a level gained on the street unlocks Build a Tower mid-visit); checked
 * twice a second, not every frame (the offer test walks the quest catalog).
 */
function refreshRockSubtitle(engine, now = Date.now()) {
  const rock = liveRock();
  if (!rock || now - rockSubtitleAt < 500) return false;
  rockSubtitleAt = now;
  const next = rockSubtitle(engine, rockRoom(rock));
  if (rock.subtitle === next) return false;
  rock.subtitle = next;
  return true;
}

/**
 * G232: houses_get_img_rewards for this player now (js/magic-rock-home.js
 * imgRewards: with no visitors, the daily stipend from level 2). G201: in
 * multiplayer the site's pool decides it (home-pool-mp-feature homeImgPool:
 * the best earlier day of what visitors did here, capped, plus the stipend).
 */
function rockImgToCollect(engine, now = Date.now()) {
  const shared = engine.query?.('homeImgPool', engine);
  if (Number.isFinite(shared)) return shared;
  return imgRewards({ level: engine.pc?.level || 1, cashedToday: rockImgDay === getGameDayKey(now) });
}

/**
 * onPlayerCollision (magic_rock.js 992-1001): coming up to the rock while it
 * has iMG for you, it says so (10 s), once a visit.
 */
function rockImgBubble(engine) {
  const rock = liveRock();
  const p = engine.player;
  if (rockBubbled || !rock || !p || mode) return;
  if (Math.abs(p.x - rock.sprite.x) > 90) return;
  rockBubbled = true;
  if (!rockImgToCollect(engine)) return;
  rockBubble = engine.say?.(rock, imgBubbleText(pcLabel(engine)), IMG_BUBBLE_MS) || null;
}

/**
 * The rock's conversation takes over from its bubble (the client draws both
 * on the rock): the bubble fades out (G253: engine.closeSay, the speech
 * bubble's own 24-frame fade).
 */
function fadeRockBubble(engine) {
  if (rockBubble && !rockBubble.destroyed) engine.closeSay?.(rockBubble);
  rockBubble = null;
}

/**
 * G231: the home street's rock, owner only, unless the tutorial's own rock
 * has the street (newxp-feature homeRockHeld). Called when the street is built
 * and every tick after, so it comes back when the tutorial's rock leaves.
 */
function syncStreetRock(engine) {
  if (scene?.room !== 'street') return;
  const owner = engine.homeContext?.().owned === true;
  const held = engine.query?.('homeRockHeld', engine) === true;
  const want = owner && !held;
  const have = liveRock();
  if (want && !have) {
    // PORCH: where you moved it, else its usual spot (STREET_ROCK).
    rockTarget = spawnRock(engine, fixtureWorldX('rock') ?? homeStreetLayout(cult).houseX + STREET_ROCK.dx, STREET_GROUND_Y, 'street');
    publish(engine);
  } else if (!want && have) {
    engine.unregister?.(have);
    rockTarget = null;
    publish(engine);
  } else if (have && refreshRockSubtitle(engine)) {
    publish(engine);
  }
}

/** QA &homerock=new (no lesson read yet) | done (every lesson read): the rock's flags, once. */
function qaRockFlags(engine) {
  if (rockDemoDone) return;
  rockDemoDone = true;
  const raw = String(engine.param?.('homerock') || '');
  if (raw === 'new') rockFlags = {};
  else if (raw === 'done') rockFlags = normalizeRockFlags({ cultivate: 'cultivate_complete', changestyle: 'howto_shown', expand: 'howto_shown' });
}

function rockRoom(target) {
  return target?.state?.room === 'street' ? 'street' : 'yard';
}

/**
 * The rock's verb rows (magic_rock.js conditions). talk to (sort_on 61)
 * follows the home verbs (53-60): on either rock while there is iMG to hand
 * over (conditions 380-385, houses_get_img_rewards), and on the home street
 * while Build a Tower is on offer (G231). #1057: not while the quest runs:
 * talk to is the rock's one-click verb, and with it off a click opens this menu.
 */
function magicRockVerbs(target, engine) {
  const room = rockRoom(target);
  const rows = rockVerbs(rockFlags, { level: engine.pc?.level || 1, room });
  const talk = (room === 'street' && towerApi.rockTalk?.(engine)) || (rockImgToCollect(engine) > 0 ? { tooltip: 'Talk to the Magic Rock!' } : null);
  if (talk) rows.push({ id: 'talk_to', label: 'talk to', enabled: true, tooltip: talk.tooltip, durationMs: 0 });
  // Ours (js/door-access.js): who may come into the house, beside the Keys row neighbours-mp-feature adds.
  const access = engine.homeContext?.().inHome ? doorAccessVerb(engine, 'house', target) : null;
  if (access) rows.push(access);
  return rows;
}

/**
 * G232: talk to's handler (magic_rock.js 387-461). Decorate ends first
 * (decoration_mode_end, 389). The day's iMG comes first, handed over once a
 * game day (427-446). #1264: the quest branch before it (418-422) only ran
 * for gods (pc.is_god, as its bubble, 988): players got the iMG. Build a
 * Tower through the rock is ours (G231, inventions rock-build-a-tower-offer):
 * it is offered on a click with no iMG waiting, then the running Tower
 * quest's line (G231).
 * With nothing to say the rock sends houses_upgrade_start (448-458): the
 * client opens HouseSignDialog. In the source that branch never runs for a
 * player: talk to is only enabled with iMG to hand over (380-385) and the
 * server checks a verb's conditions again before its handler (main.js
 * 3067-3079); it is home_sign's talk to (items/home_sign.js 26-53), the
 * street sign the rock replaced (inc_homes.js 2382-2390). It is kept here as
 * the source has it; QA opens it with window.groddleHomeRock('house_sign').
 */
function talkToRock(target, engine) {
  if (mode === 'decorate') setMode(engine, null);
  const room = rockRoom(target);
  const img = rockImgToCollect(engine);
  if (img > 0) {
    // G201: in multiplayer the site hands it over (and marks the game day cashed) first.
    const asked = engine.query?.('homeImgCollect', engine, { cashedToday: rockImgDay === getGameDayKey(Date.now()) });
    if (asked && typeof asked.then === 'function') {
      asked.then((got) => {
        if (got > 0) handOverImg(engine, got);
        else publish(engine);
      });
      return true;
    }
    return handOverImg(engine, img);
  }
  if (room === 'street' && towerApi.rockTalk?.(engine)) {
    engine.setData?.('homeRockLast', 'talk_tower');
    return towerApi.talkToRock(engine) || true;
  }
  engine.setData?.('homeRockLast', 'house_sign');
  return openHouseSign(engine);
}

/**
 * magic_rock.js 427-446: stats_add_xp(img, true) (no mood bonus), the
 * daily_img counters, houses_reset_img_rewards (no more today), and the line.
 */
function handOverImg(engine, img) {
  const pc = engine.pc;
  if (pc) {
    pc.imagination = (pc.imagination || 0) + img;
    pc.xp = (pc.xp || 0) + img;
  }
  rockImgDay = getGameDayKey(Date.now());
  fadeRockBubble(engine);
  for (const counter of dailyImgCounters(img)) engine.achievement?.(counter, 1);
  engine.query?.('daysWorkDid', 'rock', engine); // A Day's Work (days-work-feature)
  const p = engine.player;
  if (p) engine.floatText?.(p.x, p.y - 120, `+${img.toLocaleString()} iMG`, 0xf0e6d0);
  engine.pushActivity?.(`The Magic Rock handed over ${img.toLocaleString()} iMG.`);
  engine.updateHud?.();
  engine.save?.();
  engine.setData?.('homeRockLast', `img:${img}`);
  rockSays(engine, [{ text: imgRewardLine(img), response: 'OK' }]);
  publish(engine);
  return true;
}

// ---------------------------------------------------------------------------
// G232: HouseSignDialog (houses_upgrade_start)
// ---------------------------------------------------------------------------

function ensureHouseSignUi(engine) {
  if (!ensureUi(engine)) return null;
  if (!ui.sign) {
    ui.sign = el('section', { class: 'homes-sign', id: 'homes-sign', hidden: true, role: 'dialog', 'aria-label': HOUSE_SIGN.title });
    ui.sign.addEventListener('keydown', (e) => houseSignKey(engine, e));
    ui.root.append(ui.sign);
  }
  return ui.sign;
}

function closeHouseSign() {
  if (ui?.sign) ui.sign.hidden = true;
}

/** BigDialog: the arrow keys move the focus round the buttons (CLICK_SUCCESS), Enter chooses, Escape closes. */
function houseSignKey(engine, e) {
  const list = [...(ui?.sign?.querySelectorAll('.hsd-bt') || [])];
  if (!list.length) return;
  const i = list.indexOf(document.activeElement);
  if (['ArrowDown', 'ArrowRight', 'ArrowUp', 'ArrowLeft'].includes(e.key)) {
    const step = e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1 : -1;
    list[(i + step + list.length) % list.length].focus();
    engine.playSound?.('CLICK_SUCCESS', { volume: 0.32 });
  } else if (e.key === 'Escape') {
    closeHouseSign();
  } else {
    // Enter and Space click the focused button themselves; the street's own keys stay out of it.
    if (e.key === 'Enter' || e.key === ' ') e.stopPropagation();
    return;
  }
  e.preventDefault();
  e.stopPropagation();
}

/** Expansions left here (quoteYardExpansion), for the Expand button. */
function expandCountHere(engine) {
  const st = activeCult();
  const back = isBackYard(st);
  const quote = back ? quoteYardExpansion(st, engine.pc) : quoteYardExpansion(st, engine.pc, 'left');
  return houseSignCanExpand({ room: back ? 'yard' : 'street', count: quote.count || 0, countLeft: quote.countLeft || 0, countRight: quote.countRight || 0 });
}

/**
 * HouseSignDialog.as: "Your street", 200 px wide, one button a row. Expand
 * (disabled with its tip when nothing is left to expand) opens the expand
 * dialog, Change Style the styles dialog, Cultivate Land goes straight into
 * cultivation (HouseManager.startCultivation, no yard lesson check, as
 * shift+C); each closes the dialog. A disabled button clicks CLICK_FAILURE.
 */
function openHouseSign(engine) {
  const ctx = engine.homeContext?.() || {};
  if (!ctx.inHome || !scene || scene.construction) return false;
  const box = ensureHouseSignUi(engine);
  if (!box) return true;
  if (ui.styles) ui.styles.hidden = true;
  const canExpand = expandCountHere(engine);
  const act = {
    expand: () => openExpandDialog(engine),
    change_style: () => openStyleDialog(engine),
    cultivate: () => setMode(engine, 'cultivate'),
  };
  const buttons = HOUSE_SIGN.buttons.map((row) => {
    const off = row.id === 'expand' && !canExpand;
    return el('button', {
      type: 'button',
      class: `hsd-bt${off ? ' off' : ''}`,
      'data-house-sign': row.id,
      'aria-disabled': off ? 'true' : false,
      title: off ? HOUSE_SIGN.expandTip : false,
      // G253: the client's street_* icon left of the label (buildButton 146-193).
      style: `--hsd-ic:url(${houseSignArt(row.art)});--hsd-ic-h:url(${houseSignArt(row.art, 'hover')});--hsd-ic-d:url(${houseSignArt(row.art, 'disabled')})`,
      'data-house-sign-art': row.art,
      onclick: () => {
        if (off) {
          engine.playSound?.('CLICK_FAILURE', { volume: 0.4 });
          return;
        }
        engine.playSound?.('CLICK_SUCCESS', { volume: 0.32 });
        closeHouseSign();
        act[row.id]();
        publish(engine);
      },
    }, [el('span', { class: 'hsd-ic', 'aria-hidden': 'true' }), el('span', { class: 'hsd-label', text: row.label })]);
  });
  box.replaceChildren(
    el('header', {}, [
      el('h3', { text: HOUSE_SIGN.title }),
      el('button', { type: 'button', class: 'hb-close', 'aria-label': 'Close', text: '×', onclick: () => closeHouseSign() }),
    ]),
    el('div', { class: 'hsd-body' }, buttons),
  );
  box.hidden = false;
  // focusDefaultChoice: the first button.
  buttons[0]?.focus?.();
  publish(engine);
  return true;
}

/** conversation_start: the rock's pages on the familiar card. */
function rockSays(engine, lines, onComplete) {
  engine.scriptedDialogue?.({
    title: 'Magic Rock',
    kicker: 'Magic Rock',
    beats: lines.map((row) => ({ ...row })),
    onComplete,
  });
}

/** houses_expand_start -> HouseExpandYardDialog: one expansion a click, the dialog stays. */
function openExpandDialog(engine) {
  const st = activeCult();
  const back = isBackYard(st);
  const where = back ? 'yard' : 'street';
  const quote = back ? quoteYardExpansion(st, engine.pc) : quoteYardExpansion(st, engine.pc, 'left');
  const count = back ? quote.count : (quote.countLeft || 0) + (quote.countRight || 0);
  // HouseExpandYardDialog.as 137-170.
  const text = count
    ? `This ${where} can be expanded ${count} more ${count === 1 ? 'time' : 'times'}.`
    : `This ${where} can’t be expanded anymore.`;
  if (!back) {
    // The street grows left or right: the Cultivate bar has both buttons.
    setMode(engine, 'cultivate');
    return true;
  }
  const can = Boolean(count && quote.ok);
  engine.scriptedDialogue?.({
    title: `Expand your ${where}`,
    kicker: null,
    // Without the iMG the dialog's Expand button stays disabled; here the reason shows instead.
    beats: [{ text: can || !count ? text : `${text} ${quote.msg || ''}`.trim(), response: 'OK' }],
    cancelable: can,
    primaryLabel: can ? `Expand for ${quote.cost.toLocaleString()}i` : 'OK',
    cancelLabel: 'Cancel',
    onComplete: () => {
      if (!can) return;
      const res = growYard(engine, 'left');
      if (res?.ok && res.maxed !== true) setTimeout(() => openExpandDialog(engine), 450);
    },
  });
  return true;
}

/** magic_rock.js howto_* verbs: announce_vog_fade(..., {width: '600'}). */
export const ROCK_HOWTO_VOG_WIDTH = 600;

function runRockVerb(target, verbId, engine) {
  const room = rockRoom(target);
  if (!magicRockVerbs(target, engine).some((v) => v.id === verbId)) return true;
  if (verbId === 'talk_to') return talkToRock(target, engine);
  if (verbId.startsWith('howto_')) {
    const pages = readHowto(rockFlags, verbId);
    engine.save?.();
    publish(engine);
    // G311: announce_vog_fade (players/inc_announcements.js 222-262; magic_rock.js 151, 180, 209
    // pass width 600): a VOG over the street, one '//' page a click, the 0.3 black wash, no
    // speaker and no card. engine.vog is that overlay (js/vog-overlay.js, G228).
    if (pages) engine.vog?.({ lines: pages, width: ROCK_HOWTO_VOG_WIDTH });
    engine.setData('homeRockLast', verbId);
    return true;
  }
  if (verbId === 'change_style') return openStyleDialog(engine) || true;
  if (verbId === 'expand') return openExpandDialog(engine);
  if (verbId === 'cultivate_land') {
    const check = cultivateLandCheck(rockFlags, room);
    if (!check.ok) {
      rockSays(engine, check.lines);
      engine.setData('homeRockLast', 'yard_first');
      return true;
    }
    setMode(engine, 'cultivate');
    engine.setData('homeRockLast', 'cultivate_land');
    return true;
  }
  return false;
}

// ---------------------------------------------------------------------------
// Scene: the home street
// ---------------------------------------------------------------------------

/**
 * The house on the lot (G796): the furniture_chassis, one of the ten recovered houses with a
 * choice per part (js/home-house.js), picked and customized with the house's Customize verb. A
 * street style change keeps it, as the source keeps the furniture_chassis item through
 * homes_rebuild_exterior. It stands on the lot's middle with its foot on the walk line, as the
 * chassis stood on the street's door (inc_homes.js homes_restore_chassis 2478-2504), facing left.
 *
 * `house` everywhere below is the home's house ({ chassis, config, facingRight }), a chassis id
 * (its start config, facing left), or one of the remake's first home styles (meadow, firebog,
 * uralia: the house it moved to, HOUSE_FROM_HOME_STYLE).
 */
export const HOUSE_STYLE_KEYS = HOUSE_STYLE_IDS;

/** A normalized house from a house, chassis id or old home style. */
export function houseOf(house = 'cottage') {
  // A Quarter lot's house (home-house.js isLotHouse), its owner's picked house style.
  if (isLotHouse(house)) return lotHouse(house.config.sprite, house.facingRight);
  if (house && typeof house === 'object') return normalizeHouse(house);
  const id = HOUSE_FROM_HOME_STYLE[house] || house;
  return normalizeHouse({ chassis: id, facingRight: false });
}

/** The house's lot numbers (houseLot), foot-relative. */
function lotOf(house) {
  const h = houseOf(house);
  return houseLot(h.chassis, h.config, h.facingRight);
}

/**
 * PORCH (Austin 2026-11-01, "my house front is crowded"): the doorway, the house's door piece
 * and room to step up to it (G796: measured on the chassis art, home-house.js houseLot). The
 * street's own scenery keeps out of it, as street-ecology's reserved spots keep a public street's
 * doors clear (DOORCLEAR, streetReservedSpots; glitch-client DoorView.as 308-313).
 */
export const DOORWAY_GAP = 8;

/** The doorway (the house's door piece, measured on its art) in world x: { x1, x2 }. */
export function houseDoorway(layout, house = 'cottage') {
  const { door } = lotOf(house);
  return { x1: Math.round(layout.houseX + door.x1), x2: Math.round(layout.houseX + door.x2) };
}

/**
 * A Tower's doorway on the street, from its foot x: the door (door_asset_entry_basic, 75 wide)
 * TOWER_DOOR_DX either side of the foot as it faces, so both sides are kept.
 */
export function towerDoorway(footX) {
  const reach = TOWER_DOOR_DX + 38 + DOORWAY_GAP;
  return { x1: Math.round(footX - reach), x2: Math.round(footX + reach) };
}

/**
 * PLANTS (Austin 2026-11-01, "Plants by the house, thin out the ones covering the door"): the
 * house's front, everything Tiny Speck painted of it, from its left end to its right one (G796:
 * the chassis' own bounds, home-house.js houseLot). World x: { x1, x2 }.
 */
export function houseFront(layout, house = 'cottage') {
  const { bounds } = lotOf(house);
  return { x1: Math.round(layout.houseX + bounds.l), x2: Math.round(layout.houseX + bounds.r) };
}

/**
 * The planted border by the house (the street style's `trim`): where each sprite stands. It
 * stood over the deco's For Sale sign to hide it; the house decos ship without the sign since
 * FORSALE (the client hid it on a house not for sale: DoorView.as 228-232,
 * tools/deco-pipeline/door-signs.py), so the border only dresses the corner now. Thinned
 * (PLANTS): the sprites line up leftwards from the house's front (houseFront) with the doorway
 * gap, side by side, and only those that fit before the yard's own planting (the lot edge where
 * the `near` row stops, streetNearSkip) stay; the rest are not drawn. None stands on the house
 * front, so the door, its mat and the house's own art stay in view. YARDBUSH: the border is front
 * fringe too (its feet in front of the walk line); `move` (fringeMover) steps a sprite over a
 * cultivation aside, or drops it (null). The others keep their spots. PURE (world x).
 */
export function streetTrimSpots(look, layout, house = 'cottage', { move = null } = {}) {
  const front = houseFront(layout, house);
  const stop = layout.lotLeft + 40;
  let edge = front.x1 - DOORWAY_GAP;
  const out = [];
  (look?.trim || []).forEach((meta, i) => {
    const half = (meta.w * meta.scale) / 2;
    if (edge - 2 * half < stop) return;
    const x = move ? move(edge - half, half, meta) : edge - half;
    edge -= 2 * half;
    if (x != null) out.push({ meta, x, half, flip: i % 2 === 1 });
  });
  return out;
}

/**
 * YARDBUSH (Austin 2026-11-11: a Crop Garden in his yard had the street's flowering bushes
 * poking out at both ends and from behind its middle; "they should either go in front of the
 * garden or be moved to the left/right of the garden"). In Glitch a cultivation was an
 * itemstack: the server put it down at x, y (locations/inc_cultivation.js cultivation_purchase
 * 113-160: apiPutItemIntoPosition, the decos untouched), the client's placement ranges kept it
 * off other cultivations and signposts only, never decos (ContiguousPlatformLineSet.as
 * calculateRanges 73-133), and every middleground deco lay in the layer's bitmap under all the
 * item holders (MiddleGroundRenderer.as setupEndShapes 111-171: BG_ITEM, NRM_ITEM, FG_ITEM come
 * after it). So a deco standing behind a garden was simply covered by it; the yard's front row of
 * bushes stood in a band well below where items stand (2012 housing demo, JPJgjWNX1vE 1:06-1:20),
 * clear of them. Our front fringe stands 22 px in front of the walk line (nearFeetY) yet draws
 * behind the cultivations (zIndex -30), so over one it pokes out under the bed's front edge.
 * Drawing it in front instead would cover the plots a player clicks, so it moves aside
 * (fringeMover). A front-fringe piece (no `inField`) is covered when its middle (FRINGE_CORE of
 * its width: the outer edges are leaf tips and clear margin) is over a cultivation's drawn art
 * (`spans`: cultivationSpans with cultivationArtHalf). What stands in the field (`inField`) is
 * behind the walk line and stays, covered as Glitch covered it. PURE.
 */
export const FRINGE_CORE = 0.5;
/** YARDBUSH: the clear ground a moved fringe piece keeps from the cultivation's art. */
export const FRINGE_GAP = 8;
/** YARDBUSH: how far a fringe piece may move; past that it is not drawn. */
export const FRINGE_REACH = 300;

export function frontFringeCovered(spans = []) {
  return (px, half = 0, item = null) => {
    if (Number.isFinite(item?.inField)) return false;
    const core = half * FRINGE_CORE;
    return spans.some((s) => px + core > s.x1 && px - core < s.x2);
  };
}

/**
 * YARDBUSH: where a front-fringe piece stands with the cultivations (`spans`) in the yard: where
 * it was when it is not covered (frontFringeCovered); else just outside the art of the
 * cultivation it is most over (FRINGE_GAP clear), on the side its middle is nearer, or the other
 * side; or null (not drawn) when neither is within FRINGE_REACH, inside minX..maxX, clear of every
 * cultivation (with the gap) and not `blocked(x, half, item)` (the house lot, a doorway, a post or
 * fixture). A piece of a `group` is never pulled from its group: it is not drawn. Pure and from
 * the saved yard only, so every visitor sees the owner's street as the owner does.
 */
export function fringeMover(spans = [], { blocked = () => false, minX = -Infinity, maxX = Infinity, gap = FRINGE_GAP, reach = FRINGE_REACH } = {}) {
  const covered = frontFringeCovered(spans);
  const clear = (x, half, item) => x - half >= minX && x + half <= maxX
    && !spans.some((s) => x + half + gap > s.x1 && x - half - gap < s.x2)
    && !blocked(x, half, item);
  return (px, half = 0, item = null) => {
    if (!covered(px, half, item)) return px;
    if (item?.group) return null;
    const core = half * FRINGE_CORE;
    const overlap = (s) => Math.min(px + core, s.x2) - Math.max(px - core, s.x1);
    const s = spans.reduce((best, span) => (!best || overlap(span) > overlap(best) ? span : best), null);
    const left = s.x1 - gap - half;
    const right = s.x2 + gap + half;
    const sides = px <= (s.x1 + s.x2) / 2 ? [left, right] : [right, left];
    return sides.find((x) => Math.abs(x - px) <= reach && clear(x, half, item)) ?? null;
  };
}

/** Pixel art widths: patches.js soil sprites (patch-dirty.webp 115 px), mining's rocks at 0.85. */
const PATCH_SOIL_W = 115;
const ROCK_DRAW_SCALE = 0.85;

/**
 * YARDBUSH: half the width a cultivation is drawn at, for the front fringe (not its spacing
 * footprint, which is wider for a Patch or a rock): a garden's bed (footprint is the drawn bed,
 * js/garden-view.js), the Tower's chassis, a rock's sheet frame (spawnMineRock / rockStill), a
 * pod's art (POD_ART), a Patch's soil (a tree on it rises from that), a worn-out item's or a peat
 * bog's or dirt pile's proto art (js/home-proto-art.js). PURE.
 */
export function cultivationArtHalf(row) {
  const def = cultivationDef(row?.protoClass);
  if (!def) return 0;
  const proto = PROTO_DEPLETED_ART[def.protoClass];
  if (row.depleted && proto) return proto[3] / 2;
  if (def.kind === 'garden') return footprint(def.protoClass);
  if (def.kind === 'tower') return def.width / 2;
  if (def.kind === 'rock') return ((ROCK_CATALOG[rockClassFor(row.endClass)] || ROCK_CATALOG.rock_metal_1).frameWidth * ROCK_DRAW_SCALE) / 2;
  if (def.art && POD_ART[def.art]) return POD_ART[def.art].w / 2;
  if (def.kind === 'patch') return PATCH_SOIL_W / 2;
  return proto ? proto[3] / 2 : footprint(def.protoClass);
}

/**
 * The home street Mailbox's drawn span, [{ x1, x2 }] in world x, as the street draws it (its usual spot
 * at the house's sign corner, houseFixtureX, or where the owner moved it, stepped aside from the
 * yard: fixtureRx); [] in a back yard. The same for the owner and a visitor (from the saved yard).
 */
export function drawnMailboxSpan(layout, state, houseStyle = 'cottage') {
  const { signX, doorX } = houseFixtureX(layout, houseStyle);
  const rx = fixtureRx(state, 'mailbox', { at: { mailboxX: Math.round(signX), doorX, doorway: houseDoorway(layout, houseStyle) } });
  if (rx == null) return [];
  const x = layout.houseX + rx;
  return [{ x1: x - MOVABLE_FIXTURES.mailbox.half, x2: x + MOVABLE_FIXTURES.mailbox.half }];
}

/**
 * YARDBUSH: the home street's front-fringe movers (fringeMover) from its saved yard: `near` for
 * the grass and plants along the yard (kept off the house lot and a Tower's doorway,
 * streetNearSkip), `trim` for the border by the house (kept off the house front); both off the
 * signpost's post, the Magic Rock, the Butler Box, a moved Mailbox and the Mail Dispatcher
 * (groundFixtures, dispatcherRx) and on the street. PURE.
 */
export function homeFringeMovers(state, { houseStyle = 'cottage' } = {}) {
  const layout = homeStreetLayout(state);
  // The yard's cultivations, and the Mailbox where it is drawn (moved or not, after it steps aside
  // from a garden, fixtureRx): a plant under it steps aside or is not drawn, as under a cultivation
  // (Austin 2026-12-19, "Visual overlap issue": a visited street's Mailbox stood on a border plant;
  // an unmoved one did on 206 of 370 style and house pairs). Glitch drew its street decos under every
  // item (MiddleGroundRenderer.as); here the plant would read as growing through the post.
  const spans = [...cultivationSpans(state, cultivationArtHalf), ...drawnMailboxSpan(layout, state, houseStyle)];
  const fixtures = groundFixtures(layout, state);
  const disp = dispatcherRx(state);
  if (disp != null) fixtures.push({ id: 'dispatcher', x1: layout.houseX + disp - DISPATCHER_HALF, x2: layout.houseX + disp + DISPATCHER_HALF });
  const front = houseFront(layout, houseStyle);
  const coreOn = (x, half, z) => x + half * FRINGE_CORE > z.x1 && x - half * FRINGE_CORE < z.x2;
  const onFixture = (x, half) => fixtures.some((f) => coreOn(x, half, f));
  const lotOrTower = streetNearSkip(layout, { towerX: towerFootX(state) });
  const bounds = { minX: 0, maxX: layout.width };
  return {
    spans,
    near: fringeMover(spans, { ...bounds, blocked: (x, half, item) => lotOrTower(x, half, item) || onFixture(x, half) }),
    trim: fringeMover(spans, { ...bounds, blocked: (x, half) => coreOn(x, half, front) || onFixture(x, half) }),
  };
}

/** The street's Tower's foot in world x (its cultivation's spot), or null. */
function towerFootX(state) {
  const t = towerItem(state);
  return t ? homeStreetLayout(state).houseX + t.rx : null;
}

/**
 * Where the street's own grass, flowers and plants may grow (drawLandscape's `skipNear`): off
 * the house lot, and no sprite over a Tower's doorway (`towerX`, its foot, when there is one).
 * Cultivations a player planted are not scenery and are never moved; the front fringe steps
 * aside from them instead (homeFringeMovers, YARDBUSH). PURE.
 */
export function streetNearSkip(layout, { towerX = null } = {}) {
  const tower = Number.isFinite(towerX) ? towerDoorway(towerX) : null;
  return (px, half = 0) => (px > layout.lotLeft + 40 && px < layout.lotRight - 40)
    || Boolean(tower && px + half > tower.x1 && px - half < tower.x2);
}

/**
 * Where a `near` piece's feet stand over a walk line (G616). A piece with `inField` stands in
 * the field, that many px behind the walk line (never past the field's back edge, `depth`),
 * and `on` px above the ground there (a tuft on a ledge, a treetop on its trunk; negative for
 * a shadow under a trunk). Without `inField` it is the front fringe, as before: 22 px in front
 * of the walk line, lower by `below`. PURE.
 */
export function nearFeetY(item, groundY, depth = FIELD_DEPTH) {
  if (!Number.isFinite(item?.inField)) return groundY + 22 + (item?.below || 0);
  return groundY - Math.max(0, Math.min(depth, item.inField)) - (Number(item.on) || 0);
}

/**
 * The street style's `near` row along the ground (grass, flowers, plants; with `inField`, the
 * trunks, huts, ledges and tufts standing in the field): each sprite's x, half width, flip
 * and feet (`back`: its `inField` clamped to the field, or null for the front fringe),
 * skipping where `skip(px, half, item)` says, then placed where `move(px, half, item)` says
 * (YARDBUSH fringeMover: aside from a cultivation, or null: not drawn).
 *
 * The front fringe repeats from the street's left end, as it always has. A piece in the
 * field is counted from the house lot outward when the caller names the lot (`lot`: its left
 * and right edge in world x; a back yard has only a left): `offset` px out from that edge,
 * again every `every` px (once without `every`), on both sides or the one its `side` names
 * ('left' or 'right'). So the trees and huts by the house stay where they are when the yard
 * grows, and new ground brings new ones at its far end. Rows that share a `group` are one
 * thing (a trunk, its treetop and its shadow): they jitter together, and where one is
 * skipped all are. The spots come back to front: the field's pieces by depth (drawn in that
 * order, a nearer trunk covers a farther ledge), then the front fringe in the recipe's order.
 * PURE; drawLandscape draws these.
 */
export function landscapeNearSpots(style, seed, width, skip = () => false, { lot = null, move = null } = {}) {
  const out = [];
  const gone = new Set();
  const depth = fieldDepth(style);
  /** How far a row's art reaches either side of its x (its widest alt). */
  const reachOf = (item) => (Math.max(item.w || 0, ...(item.alts || []).map((alt) => alt.w || 0)) * item.scale) / 2;
  // A group runs off the street's end as one: its widest piece decides (no treetop without its trunk).
  const groupReach = new Map();
  for (const item of style?.near || []) {
    if (item.group) groupReach.set(item.group, Math.max(groupReach.get(item.group) || 0, reachOf(item)));
  }
  for (const item of style?.near || []) {
    const key = item.group || item.s;
    const back = Number.isFinite(item.inField) ? Math.max(0, Math.min(depth, item.inField)) : null;
    const every = item.every > 0 ? item.every : Infinity;
    /** One sprite of the row at x (before its jitter), the i-th of its run `tag`. */
    const place = (x, i, tag) => {
      const jx = item.jitter ? (hash01(`${seed}:near:${key}:${tag}${i}`) - 0.5) * item.jitter * 2 : 0;
      let px = x + jx;
      const part = item.group ? `${item.group}:${tag}${i}` : null;
      const row = pickAlt(item, `${seed}:near:${item.s}:${tag}${i + 1}:alt`);
      const half = (row.w * row.scale) / 2;
      if (skip(px, half, item)) {
        if (part) gone.add(part);
        return;
      }
      // YARDBUSH: the front fringe steps aside from a cultivation, or is not drawn (fringeMover).
      const moved = move ? move(px, half, item) : px;
      if (moved == null) {
        if (part) gone.add(part);
        return;
      }
      px = moved;
      const flip = hash01(`${item.s}:${tag}${i + 1}`) > 0.5;
      // Its companion (besideSpot) stands behind it where the street has room for it too.
      const pal = besideSpot(item, i, px, flip);
      if (pal) {
        const palHalf = (pal.row.w * pal.row.scale) / 2;
        const at = skip(pal.x, palHalf, item) ? null : move ? move(pal.x, palHalf, item) : pal.x;
        if (at != null) out.push({ item, row: pal.row, x: at, half: palHalf, flip, back, part });
      }
      out.push({ item, row, x: px, half, flip, back, part });
    };
    if (back == null || !lot) {
      let i = 0;
      for (let x = item.offset || 0; x < width; x += every) {
        place(x, i, '');
        i += 1;
      }
      continue;
    }
    const reach = item.group ? groupReach.get(item.group) : reachOf(item);
    for (const [side, edge, dir] of [['left', lot.left, -1], ['right', lot.right, 1]]) {
      if (!Number.isFinite(edge) || (item.side && item.side !== side)) continue;
      let i = 0;
      for (let d = item.offset || 0; d < width + reach; d += every) {
        const x = edge + dir * d;
        // Past the street's end (a piece half over the end still shows its near half).
        if (x + reach < 0 || x - reach > width) break;
        place(x, i, side === 'left' ? 'L' : 'R');
        i += 1;
      }
    }
  }
  const kept = gone.size ? out.filter((spot) => !gone.has(spot.part)) : out;
  // Back to front (a stable sort: pieces at one depth keep the recipe's order).
  return kept
    .map((spot, n) => ({ spot, n }))
    .sort((a, b) => (b.spot.back ?? -1) - (a.spot.back ?? -1) || a.n - b.n)
    .map((row) => row.spot);
}

/** The house's left end, its front door and its sign corner (where the Mailbox stands), in world x. */
export function houseFixtureX(layout, house = 'cottage') {
  const { bounds, door, sign } = lotOf(house);
  return { left: Math.round(layout.houseX + bounds.l), doorX: layout.houseX + door.x, signX: layout.houseX + sign };
}

/**
 * The street style shown: the one you chose, else the purchase look's
 * (js/home-styles.js). G263: the purchase looks start on the source's
 * tutorial styles (magic_rock.js 594-605); a home that never changed style
 * saves none, so a saved Firebog or Uralia home moves to them on load.
 */
function currentStreetStyle(engine) {
  return streetStyleFor(streetStyle, engine?.homeContext?.().style || 'meadow');
}

/** G263: the yard style: the one you chose, else the purchase look's (magic_rock.js 594-605). */
function currentYardStyle(engine) {
  return yardStyleFor(yardStyle, engine?.homeContext?.().style || 'meadow');
}

function hash01(seed) {
  let s = 2166136261;
  for (const ch of String(seed)) s = Math.imul(s ^ ch.charCodeAt(0), 16777619) >>> 0;
  return (s % 10000) / 10000;
}

function decoUrl(name) {
  return name.endsWith('.svg') ? `${DECO}${name}` : `${DECO}${name}.png`;
}

/**
 * The file a landscape deco draws from at `R` backing px per view px (js/render-density.js):
 * its sharp copy where the screen needs more texels than the 2x/3x file has (js/deco-hires.js
 * sharpDeco at this placement's own view px per logical px: an SVG rasterised at the need, or a
 * WebP sized for the largest home placement, tools/deco-pipeline/sharp.py sh), else that file.
 * Silent Orbit's craters are earthdot_grp_2 at 1.6x its 2x file: 6.4 backing px per texel on a
 * Retina window, so the art's hard-edged ellipses came out blurred. A `.svg` item (Toxic Moon's
 * moon_asset_plain) draws as its deco too: the hand-exported SVG has no viewBox and rasterised at
 * its own 90 px. A phone's R of 1 never needs a copy.
 * @returns {{ url: string, opts?: object }}
 */
export function landscapeArt(item, R, { bigTextures = false } = {}) {
  const name = String(item.s).replace(/\.svg$/, '');
  const url = `${DECO}${name}.png`;
  const logical = SHARP_DECOS.get(name)?.[2];
  const per = logical ? (item.w * item.scale) / logical : item.scale;
  const pick = sharpDeco(url, R, { per, bigTextures });
  if (!pick) return { url };
  if (pick.kind === 'svg') return { url: pick.url, opts: { raw: true, width: pick.width, height: pick.height, resolution: pick.resolution } };
  return { url: pick.url, opts: { raw: true } };
}

/** A landscape deco's box: its drawn size, flips and anchor (again after a texture swap). */
function sizeDecoSprite(spr, item, flip) {
  spr.anchor.set(0.5, item.hang ? 0 : 1);
  spr.width = item.w * item.scale;
  spr.height = item.h * item.scale;
  if (flip && !item.noFlip) spr.scale.x *= -1;
  if (item.flipY) spr.scale.y *= -1;
}

/**
 * Landscape deco sprites at the renderer's density, swapped for the copy the new density needs
 * when the renderer's resolution changes (a window dragged to another screen, a resize), as
 * js/street-render.js refreshSharpDecos does for streets. Stops when `root` is destroyed.
 */
function landscapeArtist(engine, root) {
  const renderer = engine?.renderer;
  const density = () => renderer?.resolution || 1;
  const big = () => (maxTextureSizeOf(renderer) || 4096) >= 8192;
  /** @type {{ spr: any, item: any, flip: boolean, url: string }[]} */
  const views = [];
  const sprite = (PIXI, item, x, y, flip = false) => {
    const art = landscapeArt(item, density(), { bigTextures: big() });
    const spr = decoSprite(PIXI, item, x, y, flip, textureFromUrl(art.url, art.opts));
    views.push({ spr, item, flip, url: art.url });
    return spr;
  };
  if (typeof renderer?.on === 'function') {
    let last = renderer.resolution;
    let timer = null;
    const refresh = () => {
      for (const view of views) {
        if (view.spr.destroyed) continue;
        const art = landscapeArt(view.item, density(), { bigTextures: big() });
        if (art.url === view.url) continue;
        view.url = art.url;
        const tex = textureFromUrl(art.url, art.opts);
        onLoaded(tex, () => {
          if (view.spr.destroyed || view.url !== art.url) return;
          view.spr.texture = tex;
          sizeDecoSprite(view.spr, view.item, view.flip);
        });
      }
    };
    const onResize = () => {
      if (renderer.resolution === last) return;
      last = renderer.resolution;
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (!root.destroyed) refresh();
      }, 250);
    };
    renderer.on('resize', onResize);
    root.once('destroyed', () => {
      clearTimeout(timer);
      renderer.off?.('resize', onResize);
    });
  }
  return { sprite };
}

function decoSprite(PIXI, item, x, y, flip = false, texture = null) {
  const spr = new PIXI.Sprite(texture || textureFromUrl(decoUrl(item.s)));
  sizeDecoSprite(spr, item, flip);
  if (item.tint != null) spr.tint = item.tint;
  if (item.alpha != null) spr.alpha = item.alpha;
  spr.x = x;
  spr.y = y;
  return spr;
}

/** Half the widest sprite a repeated landscape item draws (any of its alts), as sizeDecoSprite sizes it. */
export function landscapeItemHalf(item) {
  const rows = item?.alts?.length ? item.alts : [item];
  const half = Math.max(0, ...rows.map((row) => (Number(row?.w ?? item.w) || 0) * (Number(item.scale) || 0) / 2));
  const b = item?.beside;
  // A companion reaches past the piece by its offset (besideSpot).
  return b ? Math.max(half, Math.abs(Number(b.dx) || 0) + (Number(b.w) || 0) * (Number(b.scale ?? item.scale) || 0) / 2) : half;
}

/**
 * A landscape piece's companion (`beside`: { s, w, h, dx, every, scale?, tint? }), drawn next to the
 * i-th piece of its row and every `every`-th one only (Coral Caves: a pale crystal cluster beside
 * every second dark one, as header-1346981279 pairs them). It stands `dx` px to the piece's facing
 * side at the piece's feet, mirrored with it, behind it; null at the other positions. PURE.
 */
export function besideSpot(item, i, x, flip = false) {
  const b = item?.beside;
  if (!b) return null;
  const n = Math.max(1, Math.round(b.every || 1));
  if (((i % n) + n) % n !== 0) return null;
  const row = { s: b.s, w: b.w, h: b.h, scale: b.scale ?? item.scale };
  const tint = b.tint ?? item.tint;
  if (tint != null) row.tint = tint;
  if (item.alpha != null) row.alpha = item.alpha;
  return { row, x: x + (flip ? -1 : 1) * (b.dx || 0) };
}

/** A repeated item's sprite at position i: one of its alts, by a stable hash. */
function pickAlt(item, seed) {
  if (!item.alts) return item;
  return { ...item, ...item.alts[Math.floor(hash01(seed) * item.alts.length)] };
}

const hex6 = (c) => (Number(c) >>> 0).toString(16).padStart(6, '0').slice(-6);

/** Paint a 2 x 256 sky canvas with stops [[at 0..1, 0xrrggbb], ...]. */
function paintSkyCanvas(canvas, stops) {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  for (const [at, c] of stops) grad.addColorStop(at, `#${hex6(c)}`);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 2, 256);
}

/** A style's sky colours (top to bottom, evenly spaced) as gradient stops. */
const evenStops = (colors) => colors.map((c, i) => [i / Math.max(1, colors.length - 1), c]);

function gradientTexture(PIXI, ...colors) {
  const canvas = document.createElement('canvas');
  canvas.width = 2;
  canvas.height = 256;
  paintSkyCanvas(canvas, evenStops(colors));
  const texture = PIXI.Texture.from(canvas);
  return { texture, canvas };
}

/** The recipes' field: its back edge at y 586 on the old 620 px street (tools/home-styles/recipes.mjs). */
const RECIPE_FIELD_TOP = 586;
const RECIPE_FIELD_DEPTH = OLD_STREET_GROUND_Y - RECIPE_FIELD_TOP;
/**
 * How far the walkable field reaches back from the walk line, for a look
 * without its own `depth` (#117). Every home street is a clone of a `*_high`
 * template whose ground runs back to the tree line, and cultivations stand on
 * the walk line in front of it (inc_cultivation.js cultivation_purchase puts
 * the item at the x, y picked on the street's ground; GardenView.place stands
 * the bed on that y). Measured on the archived home-street renders
 * (research/wayback/raw/home-images/homestreets, a 1,000 px street at
 * height/1000): the Groddle meadows and forests show about 110 to 150 px of
 * field, the Uralia streets about 190. A large garden's bed reaches 68 px
 * above the walk line (js/garden-view.js polherb_3 at 0.7), so the field must
 * reach well past that or the bed's back row lies over the backdrop. The
 * remake's camera shows less above the ground than the 2012 client's 600 px
 * view, so a 190 px Uralia field pushed its trees off the top of the screen:
 * every look keeps this depth unless its recipe sets its own.
 */
export const FIELD_DEPTH = 130;

/** The field's depth for a look: its own `depth`, else FIELD_DEPTH. */
export function fieldDepth(look) {
  const depth = Number(look?.depth);
  return Number.isFinite(depth) && depth > RECIPE_FIELD_DEPTH ? depth : FIELD_DEPTH;
}

/**
 * Where a look's field starts (its back edge) over a walk line, and how far
 * the backdrop rises with it: everything the recipe stood at the old field's
 * back edge stands at the new one, so trees and hills keep their footing.
 * Pieces drawn down from the top (`hang`, and the `flipY` stalactites of
 * Canyon Cavern) stay where they hang.
 */
export function landscapeGeometry(look, groundY) {
  const depth = fieldDepth(look);
  return { depth, fieldTop: groundY - depth, rise: depth - RECIPE_FIELD_DEPTH };
}

/**
 * Pieces that belong in the sky or on water, never on the ground: clouds, moons, haze, flying
 * platforms, light, fireflies, the Firebog canopies drawn above the trunks, ripples on a lake.
 */
const SKY_PIECE = /cloud|moon|haze|flying_platform|light_sha|light_spot|fireflies|treetop|ripple/i;

/** Multiply two 0xRRGGBB colours (a Pixi tint on a flat colour). */
function tintColor(color, tint) {
  if (tint == null) return color;
  const ch = (shift) => Math.round((((color >> shift) & 255) * ((tint >> shift) & 255)) / 255);
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
}

/**
 * G954 (#471): the ground a layer's standing pieces stand on. The recipes stand a layer's trees,
 * hills and cliffs up to ~130 px behind the field's back edge (RECIPE_FIELD_TOP), and drew nothing
 * under them, so sky showed between their feet and the field: Bonzai's trees with their roots in
 * the air, Elated Green's hills over a pink strip. An upright phone frames the most of it, the
 * desktop crops less of it away, and the style's tile showed it too. Every home street is a clone
 * of a `*_high` template whose ground runs back to the tree line (FIELD_DEPTH), so each layer
 * gets that ground: a strip from its pieces' feet (a slanted base's higher end: ART_BASE_LIFT) down
 * to the field, the field's colour in the layer's haze (its tint). Returns { y } in recipe units (the old 620 px street) and the colour,
 * or null for a layer with nothing standing above the field (its pieces stand in it or hang).
 */
export function layerGround(look, layer) {
  let top = null;
  let topY = Infinity;
  for (const item of layer?.items || []) {
    if (item.hang || item.flipY || SKY_PIECE.test(item.s)) continue;
    const feet = item.y - artBaseLift(item);
    if (!(feet < RECIPE_FIELD_TOP)) continue;
    if (!top || feet < topY) {
      top = item;
      topY = feet;
    }
  }
  if (!top) return null;
  return { y: topY, color: tintColor(look.field, top.tint ?? layer.tint ?? null) };
}

/**
 * Lane yardsky, then lane raisedfoot: art px a standing piece's drawn base stands above its picture's bottom edge,
 * at the base's higher end, for each piece whose base would otherwise show sky under it. Tiny Speck's mountain_blue_1
 * (1648 x 550) slopes from the picture's bottom at its middle up to its left foot, 72 px over the edge, so where the
 * hills in front part a wedge of the mountain hung over the sky (Austin 2026-12-13, a 2000 x 1320 window; live
 * v0.107.0 too). The same held for 80-odd more: the Kajuu rocks' long tongues (cliff_cover_3, 124 px), the Firebog
 * horizons' rounded ends (background_horizon_bottletrees_1, 69), the Coral and Bonzai cone mountains, the hills'
 * rounded ends, and trees whose picture has empty rows under the trunk (tree_deciduous1, 31 to the trunk). The
 * archived headers show all of them standing on ground that runs on behind them, so the way the styles compose them,
 * not the art, left the sky showing. A base is the picture's lowest columns and the ground line out from them while it
 * climbs at most 1 px a column (a slanted or rounded underside, not a branch or a canopy over the ground): its
 * higher end is the value. Measured on the drawn art, public/assets/decos/groddle/<name>.webp
 * (tests/g954-landscape-standing.test.js measures every recipe piece again and fails on any that floats).
 */
export const ART_BASE_LIFT = Object.freeze({ archway_x: 131, archway_y: 42, background: 7, background_horizon_bottletrees_1: 69, background_horizon_bottletrees_2: 63, background_horizon_no_bottletrees_1: 48, backhill1_green: 18, backhill2_green: 12, bck_hill_1: 5, bck_hill_12: 8, bck_hill_8: 9, bck_rock_22: 7, boat: 78, bottletree_body1: 108, bottletree_body2: 105, bottletree_body3: 96, bottletree_body4: 101, cave_background_hill_2: 98, cliff_cover_3: 124, cliff_cover_5: 95, cliff_face_mountaineering_01a_al1: 39, cliff_face_mountaineering_01b_al1: 43, cone_top_rock_01b_al1: 138, craggyMountain_background_01: 167, craggyMountain_background_02: 71, dirt_mound_1: 122, evenground_horizon: 52, evenground_mound_1: 90, gz_ai_cc_spires: 24, heights_bush_1: 5, heights_face_1: 53, heights_face_rock_2: 20, heights_mound_3: 45, heights_tree_bare_2: 35, heights_tree_bare_3: 36, heights_tree_bare_4: 42, hill_11: 35, k03_snowball_01: 14, land_l4_mesa_1: 24, legs_moss_4: 43, mountain_blue_1: 72, mountain_blue_trees_1: 121, mountain_bonsai_01b_al1: 9, mushroom_light_tree_2_maytang: 16, mushroom_light_tree_maytang: 14, pinehills_1: 19, pinehills_distant_1: 71, rock_rubble_01b_al1: 51, rock_snowy_1a_al1: 25, snow_drift_01b_al1: 21, stalagmite_2: 35, transition_hill_1: 44, tree_02: 64, tree_03: 24, tree_6: 13, tree_9_part1: 28, tree_acacia_1: 20, tree_acacia_2: 12, tree_acacia_3: 15, tree_acacia_4: 20, tree_bare_bunch_1: 74, tree_bare_thin_1: 28, tree_coniferous1: 48, tree_coniferous_1: 28, tree_coniferous_2: 21, tree_coniferous_3: 32, tree_coniferous_4: 29, tree_coniferous_fg_1: 73, tree_coniferous_fg_2: 57, tree_coniferous_fg_3: 82, tree_dark_1: 36, tree_dead_2: 54, tree_deciduous1: 39, tree_deciduous2: 22, tree_deciduous3: 21, tree_group_bg_4_maytang: 13, tree_pineCluster2: 12, tree_pineCluster3: 10, tree_pineCluster4: 18, underground_bogwillow: 8, wallpaper_tree_short_1: 17, zutto_hill_1: 74 });

/** A standing piece's base lift (ART_BASE_LIFT) in recipe px at its scale: the most of its alts' and its companion's (`beside`). */
function artBaseLift(item) {
  const rows = [item, ...(item?.alts || []), ...(item?.beside ? [item.beside] : [])];
  return Math.max(0, ...rows.map((row) => (ART_BASE_LIFT[row?.s] || 0) * (Number(row?.scale ?? item.scale) || 0)));
}

/**
 * A style's landscape (js/home-styles.js looks): the sky, parallax layers, the
 * walkable field with its soil, what stands in the field (the `near` rows with
 * `inField`, counted from the house `lot`) and grass and plants along it. Item
 * y values are on the old 620 px street, moved down by `lift` and up by the
 * deeper field's rise (landscapeGeometry). Returns the parallax update for
 * bgLayer.updateParallax.
 */
export function drawLandscape(engine, root, style, seed, { width, groundY, lift, skipNear = () => false, moveNear = null, lot = null }) {
  const { fieldTop, rise } = landscapeGeometry(style, groundY);
  const { PIXI } = engine;
  const artist = landscapeArtist(engine, root);
  const skyPaint = gradientTexture(PIXI, ...style.sky);
  const sky = new PIXI.Sprite(skyPaint.texture);
  sky.zIndex = -100;
  // The profile's diorama (js/home-layout-scene.js) draws these from their colours.
  sky.homeLayoutSky = style.sky;
  root.addChild(sky);
  // SKY FILL (js/location-view.js stageBandColour): the sky is pinned to the view, so its top colour
  // is the canvas's top edge; the band over a short yard on an upright phone carries it on up.
  root.skyTop = `#${(style.sky[0] >>> 0).toString(16).padStart(6, '0').slice(-6)}`;
  const daySkyTop = root.skyTop;

  const parallax = [];
  const spanFor = (f) => width * f + VIEW_W * (1 - f) + 400;
  // G951: what the camera can show past the street's ends, the drawer open or the street narrower
  // than the view (js/landscape-reach.js); the field, soil and every layer reach it.
  const ground = landscapeWindow(width, 1, VIEW_W);
  // #749 at home: the style's layers, furthest first, for the clock sky's tint by depth.
  const farLayers = [];
  if (style.stars) {
    // A night sky: fixed dots, as the Toxic Moon and Midnight Glow headers show.
    const lc = new PIXI.Container();
    lc.zIndex = -99;
    const dots = new PIXI.Graphics();
    const f = 0.02;
    const span = spanFor(f);
    const count = Math.round((style.stars.count * span) / 1000);
    for (let i = 0; i < count; i += 1) {
      const x = hash01(`${seed}:star:x:${i}`) * span - 200;
      const y = -120 + hash01(`${seed}:star:y:${i}`) * (style.stars.maxY + 120) + lift;
      const r = 0.8 + hash01(`${seed}:star:r:${i}`) * 1.6;
      dots.circle(x, y, r).fill({ color: style.stars.color ?? 0xffffff, alpha: 0.5 + hash01(`${seed}:star:a:${i}`) * 0.5 });
    }
    lc.addChild(dots);
    lc.parallaxF = f;
    root.addChild(lc);
    parallax.push(lc);
  }
  style.layers.forEach((layer, li) => {
    const lc = new PIXI.Container();
    lc.zIndex = -90 + li;
    // A layer spans what the camera can reveal at its parallax rate.
    const span = spanFor(layer.f);
    const win = landscapeWindow(width, layer.f, VIEW_W);
    if (layer.band) {
      const band = new PIXI.Graphics();
      const by = layer.band.y + lift - rise;
      const bx = Math.min(-200, win.left - 50);
      const bw = Math.max(span, win.right) + 200 - bx;
      band.rect(bx, by, bw, layer.band.h).fill({ color: layer.band.color, alpha: layer.band.alpha ?? 1 });
      band.homeLayoutFills = [[bx, by, bw, layer.band.h, layer.band.color, layer.band.alpha ?? 1]];
      lc.addChild(band);
    }
    const lg = layerGround(style, layer);
    if (lg) {
      // G954: the ground under this layer's pieces, down behind the field (layerGround).
      const strip = new PIXI.Graphics();
      const gy = lg.y + lift - rise;
      const gx0 = Math.min(-200, win.left - 50);
      const gw0 = Math.max(span, win.right) + 200 - gx0;
      const gh = fieldTop + 4 - gy;
      strip.rect(gx0, gy, gw0, gh).fill(lg.color);
      strip.homeLayoutFills = [[gx0, gy, gw0, gh, lg.color, 1]];
      lc.addChild(strip);
    }
    for (const item of layer.items || []) {
      // Piece i stands at base + i * every as it always did; G951 adds pieces either side
      // wherever the camera can still see the row (rowRange), never fewer than before.
      const base = (item.offset || 0) - 200;
      const run = rowRange({ base, every: item.every, half: landscapeItemHalf(item), jitter: item.jitter || 0 }, win);
      const last = Math.max(run.last, Math.ceil((span - base) / item.every) - 1);
      for (let i = run.first; i <= last; i += 1) {
        const x = base + i * item.every;
        const jx = item.jitter ? (hash01(`${seed}:${li}:${item.s}:${i}`) - 0.5) * item.jitter * 2 : 0;
        const row = pickAlt(item, `${seed}:${li}:${item.s}:${i}:alt`);
        if (row.tint == null && layer.tint != null) row.tint = layer.tint;
        const flip = hash01(`${item.s}:${i}:flip`) > 0.5;
        const y = item.y + lift - (item.hang || item.flipY ? 0 : rise);
        const pal = besideSpot(item, i, x + jx, flip);
        if (pal) {
          if (pal.row.tint == null && layer.tint != null) pal.row.tint = layer.tint;
          lc.addChild(artist.sprite(PIXI, pal.row, pal.x, y, flip));
        }
        lc.addChild(artist.sprite(PIXI, row, x + jx, y, flip));
      }
    }
    if (layer.alpha != null) lc.alpha = layer.alpha;
    lc.parallaxF = layer.f;
    root.addChild(lc);
    parallax.push(lc);
    farLayers.push(lc);
  });

  // The walkable field and the soil cross-section below it, as far as the camera can see (G951).
  const gx = ground.left - 50;
  const gw = ground.right + 50 - gx;
  const field = new PIXI.Graphics();
  field.zIndex = -40;
  field.rect(gx, fieldTop, gw, groundY - fieldTop + 40).fill(style.field);
  field.rect(gx, groundY + 10, gw, 30).fill({ color: style.fieldDark, alpha: 0.5 });
  field.homeLayoutFills = [[gx, fieldTop, gw, groundY - fieldTop + 40, style.field, 1], [gx, groundY + 10, gw, 30, style.fieldDark, 0.5]];
  root.addChild(field);
  const soilFill = new PIXI.Graphics();
  soilFill.zIndex = -39.5;
  soilFill.rect(gx, groundY + 30, gw, 240).fill(style.soilColor || 0x5c3b25);
  soilFill.homeLayoutFills = [[gx, groundY + 30, gw, 240, style.soilColor || 0x5c3b25, 1]];
  root.addChild(soilFill);
  const soilW = 1038 * 0.6;
  if (!style.soil) {
    soilFill.rect(gx, groundY + 30, gw, 6).fill({ color: 0x000000, alpha: 0.22 });
    soilFill.homeLayoutFills.push([gx, groundY + 30, gw, 6, 0x000000, 0.22]);
    for (let x = 30 - 140 * Math.ceil(Math.max(0, -ground.left) / 140); x < ground.right; x += 140) {
      const r = 6 + hash01(`pebble:${x}`) * 10;
      soilFill.ellipse(x + hash01(`p2:${x}`) * 60, groundY + 70 + hash01(`p3:${x}`) * 50, r * 1.6, r).fill({ color: 0x000000, alpha: 0.14 });
    }
  }
  // The cross-section's tiles keep their place in the street; more run on past either end.
  // Every other tile is mirrored and each overlaps the last so the grass edge meets (G997).
  for (const { x, flip } of style.soil ? soilTiles(soilW, ground.left, Math.max(width + soilW, ground.right)) : []) {
    const soil = new PIXI.Sprite(textureFromUrl(decoUrl(style.soil)));
    soil.anchor.set(flip ? 1 : 0, 0);
    soil.width = soilW;
    soil.height = 150;
    if (flip) soil.scale.x *= -1;
    soil.x = x;
    soil.y = groundY + 26;
    soil.zIndex = -39;
    root.addChild(soil);
  }
  // What stands in the field (trunks, huts, ledges: `inField`, back to front) and the grass,
  // flowers and plants along the yard, kept off the house lot (landscapeNearSpots).
  const near = new PIXI.Container();
  near.zIndex = -30;
  const depth = groundY - fieldTop;
  for (const spot of landscapeNearSpots(style, seed, width, skipNear, { lot, move: moveNear })) {
    const row = spot.row;
    if (row.tint == null && style.nearTint != null) row.tint = style.nearTint;
    near.addChild(artist.sprite(PIXI, row, spot.x, nearFeetY(spot.item, groundY, depth), spot.flip));
  }
  root.addChild(near);

  // #749 at home (js/sky-clock.js, ours): the clock's sky, as street-render.js setSkyLook draws it
  // on a public street (js/sky-clock-view.js). The look's three stops over the style's own gradient,
  // the stars pinned to the view over it (the sky is as far as it goes), each layer tinted by depth
  // (farLayerTint: the furthest the most); the field, the house and what stands in the yard take only
  // the world tint. Meteors just in front of the style's furthest layer (zIndex -90), as on a street.
  const clockSky = clockSkyView(PIXI, root, {
    starZ: -99.5,
    meteorZ: style.layers.length > 1 ? -89.5 : -98.5,
    // The sun and moon (sky-orb.js), when the scene offers them (the home street and the back yard): over the stars, behind the layers.
    orbZ: -99.4,
    streetW: width,
    horizonY: fieldTop,
    // The sun and moon ride the style's farthest layer (its smallest parallax), as its painted hills do.
    far: farOrbLayer(style.layers),
    paint: (next) => {
      paintSkyCanvas(skyPaint.canvas, next ? [[0, next.stops[0]], [next.at, next.stops[1]], [1, next.stops[2]]] : evenStops(style.sky));
      skyPaint.texture.source?.update?.();
      root.skyTop = next ? `#${hex6(next.stops[0])}` : daySkyTop;
    },
    tint: (next) => {
      const n = farLayers.length;
      farLayers.forEach((lc, li) => {
        lc.tint = next ? farLayerTint(next.art, n > 1 ? (n - 1 - li) / (n - 1) : 1) : 0xffffff;
      });
    },
  });

  return {
    artist,
    // #749 at home: the style's sky for the clock (top and bottom of its gradient), whether it paints its own stars,
    // and the sun or moon it paints (sky-orb.js lookOwnOrb: Takia Taken's crescent), so ours stays away.
    skyGradient: { top: hex6(style.sky[0]), bottom: hex6(style.sky[style.sky.length - 1]), ownStars: Boolean(style.stars), ownOrb: lookOwnOrb(style) },
    setSkyLook: clockSky.setSkyLook,
    skyLookNow: clockSky.skyLookNow,
    meteorLayer: clockSky.meteorLayer,
    skyOrbLayer: clockSky.skyOrbLayer,
    update(camX, camY, vpW, skyH, vpH = skyH) {
      sky.x = camX;
      sky.y = camY;
      sky.width = vpW;
      sky.height = skyH;
      for (const lc of parallax) lc.x = camX * (1 - lc.parallaxF);
      clockSky.place(camX, camY, vpW, skyH, vpH);
    },
  };
}

/**
 * G796: the house's pieces (composeHouse) in a container whose origin is its foot. Each piece is
 * a 1x file (tools/house-art); js/sprite-hires.js loads its 3x twin on dense screens.
 * I440 (ours, Austin 2026-12-11): a Firebog House's flames are pieces of their own behind its cut
 * branches, moving (js/house-flames.js: flicker, glow and embers; still under reduced motion).
 */
export function houseContainer(PIXI, house, { staff = false, architect = false } = {}) {
  const box = new PIXI.Container();
  let lot = null;
  const ops = [];
  for (const op of composeHouse(house.chassis, house.config, house.facingRight, { flames: true })) {
    ops.push(op);
    if (op.part === 'lot') lot = op;
    // A lot's house is its deco (op.url: js/deco-hires.js picks the file); a chassis piece a house-art file.
    const tex = textureFromUrl(op.url || `${HOUSE_ART_DIR}${op.file}`);
    const spr = new PIXI.Sprite(tex);
    spr.anchor.set(op.anchorX, op.anchorY);
    spr.scale.set(op.scaleX, op.scaleY);
    if (op.url) {
      // A deco's file is its 2x or 3x art: drawn at the house's own size once it has loaded (as a block's lot is).
      const fit = () => {
        if (spr.destroyed) return;
        spr.width = op.w * Math.abs(op.scaleX);
        spr.height = op.h * Math.abs(op.scaleY);
        // Turned round (Flip): mirrored, whatever the width setter kept.
        spr.scale.x = Math.abs(spr.scale.x) * (op.scaleX < 0 ? -1 : 1);
      };
      fit();
      if (!isLoaded(tex.source)) onLoaded(tex.source, fit);
    }
    spr.x = op.x;
    spr.y = op.y;
    spr.houseLayer = op.part || 'band';
    if (op.part === 'flame') spr.houseOp = op;
    box.addChild(spr);
  }
  attachHouseFlames(PIXI, box);
  // The Staff plaque (js/staff-plaque.js): an administrator's Quarter lot house (a deco with a plaque) says Staff on it.
  // Tier 5 Architect of Ur plaque shows in warm gold/brass when enabled and never clobbers Staff.
  const showArchitect = !staff && architect === true;
  const at = (staff || showArchitect) && lot ? staffPlaqueAt(house.config?.sprite, lot.w, lot.h, lot.scaleX < 0) : null;
  if (at) {
    const plaque = staffPlaqueView(PIXI, at, { architect: showArchitect });
    plaque.houseLayer = showArchitect ? 'architect' : 'staff';
    box.addChild(plaque);
    if (showArchitect) box.architectPlaque = plaque;
    else box.staffPlaque = plaque;
  }
  // A chassis house has no plaque of its own: an administrator's (or Tier 5 Architect's) has the small one by its door.
  const home = lot || (!staff && !showArchitect) ? null : homePlaqueAt(ops);
  if (home) {
    const plaque = homePlaqueView(PIXI, home, { staff, architect: showArchitect, texture: textureFromUrl(HOME_PLAQUE_URL) });
    plaque.houseLayer = 'plaque';
    box.addChild(plaque);
    box.homePlaque = plaque;
    if (plaque.staff) box.staffPlaque = plaque.staff;
    if (plaque.architect) box.architectPlaque = plaque.architect;
  }
  return box;
}

function streetBackground(engine, styleKey, houseStyle = 'cottage', { staff = false, architect = false, owner = 0, lamp } = {}) {
  const { PIXI } = engine;
  const style = streetLook(styleKey);
  const seed = style.seed || styleKey;
  const layout = homeStreetLayout(cult);
  const width = layout.width;
  // YARDBUSH: the front fringe steps aside from the cultivations (the owner's, for a visitor:
  // withOwnersHome swaps `cult`).
  const movers = homeFringeMovers(cult, { houseStyle });
  const root = new PIXI.Container();
  root.sortableChildren = true;
  const land = drawLandscape(engine, root, style, seed, {
    width,
    groundY: STREET_GROUND_Y,
    lift: STREET_LIFT,
    // Grass, flowers and plants along the yard, kept off the house lot and a Tower's doorway,
    // the front fringe aside from the cultivations (YARDBUSH).
    skipNear: streetNearSkip(layout, { towerX: towerFootX(cult) }),
    moveNear: movers.near,
    // What stands in the field is counted from the house lot outward (landscapeNearSpots).
    lot: { left: layout.lotLeft, right: layout.lotRight },
  });

  // G796: the house, its foot on the lot's middle (the chassis on the street's door).
  const h = houseOf(houseStyle);
  const house = houseContainer(PIXI, h, { staff, architect });
  house.x = layout.houseX;
  house.y = STREET_GROUND_Y;
  house.zIndex = -20;
  // The profile's diorama names it (a Quarter lot's house by its kind: home-house.js houseLayoutStyle).
  house.homeLayout = { k: 'house', s: houseLayoutStyle(h) };
  root.addChild(house);
  // I766, I417 (js/home-front.js): its chimney smokes while its owner is signed in, its windows glow while a lamp is on.
  setHomeStreetOwner(owner);
  dressHouse(PIXI, house, h, owner === 0 ? { own: true } : { owner, lamp: lamp === true });
  // A planted border along the front of the house, from its left corner, clear of the doorway
  // (PORCH) and of the cultivations (YARDBUSH).
  const trim = new PIXI.Container();
  trim.zIndex = -19;
  const { doorX, signX } = houseFixtureX(layout, houseStyle);
  for (const spot of streetTrimSpots(style, layout, houseStyle, { move: movers.trim })) {
    const row = style.nearTint != null && spot.meta.tint == null ? { ...spot.meta, tint: style.nearTint } : spot.meta;
    trim.addChild(land.artist.sprite(PIXI, row, spot.x, STREET_GROUND_Y + 20, spot.flip));
  }
  root.addChild(trim);

  root.worldH = STREET_WORLD_H;
  // HOUSE FIT (Austin 2026-11-22, "Raise it on home streets"): the stage zooms out until the whole
  // house shows over the walk line (js/location-view.js stageFor `fitViewH`), the owner's house
  // for a visitor too; other streets carry none, so their camera is untouched.
  root.fitViewH = houseFitViewH(h.chassis, h.config, h.facingRight, { groundY: STREET_GROUND_Y, worldH: STREET_WORLD_H });
  // HOUSE ZOOM (#1854, Austin's pick 2026-12-25): that fit is the zoom's Wide end, and the zoom goes on in
  // to Original (js/location-view.js stageFor `fitZoom`), except while the house is being changed: then it shows whole.
  Object.defineProperty(root, 'fitZoom', { get: () => !housePickerOpen() });
  // #790: the walk line, and the porches, steps and branches the house's style adds (home-house.js houseLines),
  // for players and, where the source's line holds items, for stacks let go over them.
  root.platformsScreen = [
    { id: 'home-ground', x1: 0, y1: STREET_GROUND_Y, x2: width, y2: STREET_GROUND_Y, pc_perm: -1 },
    ...houseLines(h, layout.houseX, STREET_GROUND_Y),
  ];
  root.updateParallax = (camX, camY, vpW, vpH, skyH = vpH) => land.update(camX, camY, vpW, skyH, vpH);
  // #749 at home: the home street follows the clock's sky (game.js applySkyClock, js/sky-clock.js).
  root.homePlace = 'street';
  root.skyGradient = land.skyGradient;
  root.setSkyLook = land.setSkyLook;
  root.skyLookNow = land.skyLookNow;
  root.meteorLayer = land.meteorLayer;
  // The sun and moon (features/sky-orb-feature.js): the home street is open sky, as the back yard is (interiorBackground).
  root.skyOrbLayer = land.skyOrbLayer;
  root.houseDoorX = doorX;
  root.houseSignX = signX;
  root.houseDoorway = houseDoorway(layout, houseStyle);
  // G796: the door piece's top (its hit area reaches up to it: a door up a house's steps).
  root.houseDoorTop = lotOf(houseStyle).door.top;
  root.streetStyle = styleKey;
  return root;
}

/** The drawn Mailbox and door x on this street (they follow the house style), and the doorway (door and mat). */
function streetFixtureAt() {
  const bg = scene?.background;
  const layout = homeStreetLayout(cult);
  return {
    mailboxX: Math.round(bg?.houseSignX ?? layout.houseX - 260),
    doorX: bg?.houseDoorX ?? layout.houseX,
    ...(bg?.houseDoorway ? { doorway: bg.houseDoorway } : {}),
  };
}

/** A movable fixture's world x on your own home street (its usual spot until moved), or null. */
function fixtureWorldX(id, excludeId = null) {
  if (scene?.room !== 'street' || isBackYard(cult)) return null;
  const rx = fixtureRx(cult, id, { excludeId, at: streetFixtureAt() });
  return rx == null ? null : homeStreetLayout(cult).houseX + rx;
}

/** The Mail Dispatcher's world x on your own home street (mail-courier-feature draws it), or null. */
function dispatcherWorldX(excludeId = null) {
  return fixtureWorldX('dispatcher', excludeId);
}

/*
 * Moving the Mail Dispatcher (lane HOMEMAIL: "can I move my mail dispatcher?"). Reimagined: the
 * source rebuilt it with the mailbox from the street template whenever a player street changed
 * (locations/inc_upgrades.js upgrades_recreate_classes), so no player ever moved it. Here
 * Cultivate carries it too, on your home street: click it (or the banner's Move Mail Dispatcher)
 * for Move and Back to its usual spot, or press and drag it. It sets down only where it is clear
 * of the street's ends, the fixtures and your cultivations (home-street-fixtures dispatcherFits);
 * the spot is saved with the street (cult.dispatcherRx, x from the house's centre), solo and online.
 *
 * PORCH (Austin 2026-11-01, "my house front is crowded"): the Mailbox and the Magic Rock move the
 * same way (Move Mailbox, Move Magic Rock; cult.mailboxRx / cult.rockRx), reimagined as well: the
 * source put the Mailbox with the street template and the rock at (221, -144) right of the door
 * (inc_homes.js homes_demo_frontyard 2469-2471) and never moved either. They are part of the
 * street, not items: nothing is created or moved in value, so the ledger is not involved.
 */
let dimmedFixture = null;

/** The movable fixture's interactable on your street (the rock: the street's own, not the yard's). */
function fixtureTarget(engine, id) {
  const meta = MOVABLE_FIXTURES[id];
  if (!meta) return null;
  return (engine?.interactables || []).find((t) => t.classId === meta.classId && t.sprite && !t.sprite.destroyed
    && (id !== 'rock' || t.state?.room === 'street')) || null;
}

function canMoveFixture(engine, id) {
  return mode === 'cultivate' && scene?.room === 'street' && Boolean(fixtureTarget(engine, id));
}

/** The movable fixture whose drawn art is under a world point, or null. */
function fixtureAt(engine, p) {
  if (scene?.room !== 'street') return null;
  for (const id of ['dispatcher', 'mailbox', 'rock', 'radio']) {
    const s = fixtureTarget(engine, id)?.sprite;
    const meta = MOVABLE_FIXTURES[id];
    if (s && Math.abs(p.x - s.x) <= meta.half && p.y <= s.y + 10 && p.y >= s.y - meta.tall) return id;
  }
  return null;
}

/** Whether it may stand at world x now: on the street, clear of the door, the other fixtures and the cultivations. */
function fixtureCheck(id, x) {
  const layout = homeStreetLayout(cult);
  return fixtureFits(layout, id, Math.round(x), fixtureObstacles(cult, id, { at: streetFixtureAt() }));
}

/** While you carry it, the one standing there fades back. */
function dimFixture(engine, id, on) {
  if (dimmedFixture && !dimmedFixture.destroyed) dimmedFixture.alpha = 1;
  dimmedFixture = null;
  const s = on ? fixtureTarget(engine, id)?.sprite : null;
  if (!s) return;
  s.alpha = 0.35;
  dimmedFixture = s;
}

function selectFixture(engine, id) {
  if (!canMoveFixture(engine, id)) return false;
  if (placing) cancelCarry(engine);
  selected = { kind: 'fixture', id };
  drawCultivationMarkers(engine);
  renderBar(engine);
  publish(engine);
  return true;
}

/** Carry it with the pointer, or at your feet ('avatar': walk it over, then Place). */
function beginFixtureMove(engine, id, by = 'pointer') {
  if (!canMoveFixture(engine, id)) return false;
  placing = { kind: 'fixture', id, classTsid: MOVABLE_FIXTURES[id].classId, moveId: id };
  selected = { kind: 'fixture', id };
  carryBy = by;
  if (by === 'avatar') pointer.inside = false;
  makeGhost(engine);
  dimFixture(engine, id, true);
  renderBar(engine);
  if (by === 'avatar') {
    syncFloating(engine, true);
    ui?.builder?.place?.focus?.({ preventScroll: true });
  }
  publish(engine);
  return true;
}

/** Stand them where they now belong (mail-courier-feature checks the dispatcher every 400 ms as well). */
function settleFixtures(engine) {
  for (const id of MOVABLE_FIXTURE_IDS) {
    const t = fixtureTarget(engine, id);
    const x = fixtureWorldX(id);
    if (t && x != null) t.sprite.x = Math.round(x);
  }
}

function placeFixture(engine, id, x) {
  const fit = fixtureCheck(id, x);
  if (!fit.ok) {
    engine.toast(fit.msg);
    engine.playSound?.('CLICK_FAILURE', { volume: 0.4 });
    fixtureLast[id] = `refused:${fit.reason}`;
    publish(engine);
    return fit;
  }
  const key = MOVABLE_FIXTURES[id].key;
  cult[key] = Math.round(x) - homeStreetLayout(cult).houseX;
  placing = null;
  selected = { kind: 'fixture', id };
  destroyGhost();
  settleFixtures(engine);
  engine.playSound?.('ITEM_DROP', { volume: 0.45 });
  engine.pushActivity(fixtureText(id).moved);
  fixtureLast[id] = `moved:${cult[key]}`;
  engine.save();
  drawCultivationMarkers(engine);
  renderBar(engine);
  publish(engine);
  return { ok: true, x: Math.round(x), rx: cult[key] };
}

/** Back to its usual spot. */
function resetFixture(engine, id) {
  if (savedFixtureRx(cult, id) == null) return { ok: false, reason: 'usual' };
  delete cult[MOVABLE_FIXTURES[id].key];
  if (placing?.kind === 'fixture') {
    placing = null;
    destroyGhost();
  }
  settleFixtures(engine);
  engine.playSound?.('ITEM_DROP', { volume: 0.45 });
  engine.pushActivity(fixtureText(id).resetDone);
  fixtureLast[id] = 'usual';
  engine.save();
  drawCultivationMarkers(engine);
  renderBar(engine);
  publish(engine);
  return { ok: true };
}

/** The selected fixture's actions, floating by it: Move, Back to its usual spot. */
function fixturePop(engine) {
  const id = selected?.kind === 'fixture' ? selected.id : null;
  if (!id || placing || !canMoveFixture(engine, id)) return null;
  const text = fixtureText(id);
  const moved = savedFixtureRx(cult, id) != null;
  return {
    key: `f:${id}:${moved ? 1 : 0}`,
    title: text.label,
    sub: text.sub,
    actions: [
      { label: text.move, primary: true, title: text.moveTitle, attrs: { 'data-home-action': `${id}-move` }, onClick: () => beginFixtureMove(engine, id, 'avatar') },
      {
        label: text.reset,
        disabled: !moved,
        title: moved ? text.resetTitle : text.atUsual,
        attrs: { 'data-home-action': `${id}-reset` },
        onClick: () => resetFixture(engine, id),
      },
      // Report 153: the Mail Dispatcher (our own addition to the street) can be put away.
      ...(id === 'dispatcher' ? [dispatcherPutAwayAction(engine)] : []),
      // G1245: so can the Vine Radio (ours); it keeps its music for when it is put out again.
      ...(id === 'radio' ? [{
        label: RADIO_TEXT.putAway,
        title: RADIO_TEXT.putAwayTitle,
        attrs: { 'data-home-action': 'radio-put-away', 'data-home-radio': 'put-away' },
        onClick: () => putAwayHomeRadio(engine),
      }] : []),
    ],
  };
}

/** Report 153: the Put away button (in the Mail Dispatcher's Cultivate actions). */
function dispatcherPutAwayAction(engine) {
  const busy = dispatcherBusy(engine);
  return {
    label: DISPATCHER_TEXT.putAway,
    disabled: busy,
    title: busy ? DISPATCHER_TEXT.putAwayBusy : DISPATCHER_TEXT.putAwayTitle,
    attrs: { 'data-home-action': 'dispatcher-put-away', 'data-home-dispatcher': 'put-away' },
    onClick: () => putAwayHomeDispatcher(engine),
  };
}

/** A parcel run or an open Send mail window holds the Mail Dispatcher on the street (mail-courier-feature). */
function dispatcherBusy(engine) {
  return engine?.query?.('mailDispatcherBusy', engine) === true;
}

/** Your own home street (not a back yard), where the Mail Dispatcher stands or can be put out. */
function onOwnHomeStreet() {
  return scene?.room === 'street' && !isBackYard(cult);
}

/**
 * Report 153 (Austin 2026-11-09: owners can put it away). Takes the Mail Dispatcher off your
 * street; the spot it stood on is kept for Put out. Saved with the street (cult.dispatcherAway),
 * solo and online, like its spot. The mail courier drops its sprite at once (mailDispatcherSync).
 */
function putAwayHomeDispatcher(engine) {
  if (!onOwnHomeStreet() || dispatcherAway(cult)) return { ok: false, reason: 'away' };
  if (dispatcherBusy(engine)) {
    engine.toast?.(DISPATCHER_TEXT.putAwayBusy);
    engine.playSound?.('CLICK_FAILURE', { volume: 0.4 });
    fixtureLast.dispatcher = 'refused:busy';
    publish(engine);
    return { ok: false, reason: 'busy' };
  }
  if (placing?.kind === 'fixture' && placing.id === 'dispatcher') cancelCarry(engine);
  if (selected?.kind === 'fixture' && selected.id === 'dispatcher') selected = null;
  dimFixture(engine, 'dispatcher', false);
  putAwayDispatcher(cult);
  engine.query?.('mailDispatcherSync', engine);
  engine.playSound?.('ITEM_PICKUP', { volume: 0.45 });
  engine.pushActivity?.(DISPATCHER_TEXT.putAwayDone);
  fixtureLast.dispatcher = 'away';
  engine.save?.();
  if (mode) {
    drawCultivationMarkers(engine);
    renderBar(engine);
  }
  publish(engine);
  return { ok: true };
}

/** Report 153: Put out Mail Dispatcher (Cultivate): at its last spot if it still fits, else the usual one. */
function putOutHomeDispatcher(engine) {
  if (!onOwnHomeStreet()) return { ok: false, reason: 'street' };
  const out = putOutDispatcher(cult, { at: streetFixtureAt() });
  if (!out.ok) return { ok: false, reason: 'out' };
  engine.query?.('mailDispatcherSync', engine);
  engine.playSound?.('ITEM_DROP', { volume: 0.45 });
  engine.pushActivity?.(DISPATCHER_TEXT.putOutDone);
  fixtureLast.dispatcher = `out:${out.kept ? 'last' : 'usual'}`;
  engine.save?.();
  if (mode) {
    // Select it so its actions (Move, Back to its usual spot, Put away) are at hand.
    if (mode === 'cultivate' && fixtureTarget(engine, 'dispatcher')) selected = { kind: 'fixture', id: 'dispatcher' };
    drawCultivationMarkers(engine);
    renderBar(engine);
  }
  publish(engine);
  return { ok: true, kept: out.kept, rx: out.rx };
}

/** G1245: does the player own the Vine Radio (the crabs' quest done)? QA: &radiodemo makes it so. */
function ownsRadio(engine) {
  return radioOwned(engine?.questState) || engine?.query?.('vineRadioOwned', engine) === true;
}

/**
 * G1245: Put away (its Cultivate actions): the Vine Radio leaves the street; its spot and its music
 * are kept. The radio feature drops its sprite and the street's music goes back to its own.
 */
function putAwayHomeRadio(engine) {
  if (!onOwnHomeStreet() || !radioOut(cult)) return { ok: false, reason: 'away' };
  if (placing?.kind === 'fixture' && placing.id === 'radio') cancelCarry(engine);
  if (selected?.kind === 'fixture' && selected.id === 'radio') selected = null;
  dimFixture(engine, 'radio', false);
  putAwayRadio(cult);
  engine.query?.('vineRadioSync', engine);
  engine.playSound?.('ITEM_PICKUP', { volume: 0.45 });
  engine.pushActivity?.(RADIO_TEXT.putAwayDone);
  fixtureLast.radio = 'away';
  engine.save?.();
  if (mode) {
    drawCultivationMarkers(engine);
    renderBar(engine);
  }
  publish(engine);
  return { ok: true };
}

/** G1245: Put out Vine Radio (the Cultivate banner): at its last spot if it still fits, else its usual one. */
function putOutHomeRadio(engine) {
  if (!onOwnHomeStreet()) return { ok: false, reason: 'street' };
  if (!ownsRadio(engine)) return { ok: false, reason: 'not_owned' };
  const out = putOutRadio(cult, { at: streetFixtureAt() });
  if (!out.ok) return { ok: false, reason: 'out' };
  engine.query?.('vineRadioSync', engine);
  engine.playSound?.('ITEM_DROP', { volume: 0.45 });
  engine.pushActivity?.(RADIO_TEXT.putOutDone);
  fixtureLast.radio = `out:${out.kept ? 'last' : 'usual'}`;
  engine.save?.();
  if (mode) {
    if (mode === 'cultivate' && fixtureTarget(engine, 'radio')) selected = { kind: 'fixture', id: 'radio' };
    drawCultivationMarkers(engine);
    renderBar(engine);
  }
  publish(engine);
  return { ok: true, kept: out.kept, rx: out.rx };
}

/**
 * The banner's Move Mailbox, Move Magic Rock and Move Mail Dispatcher (those on the street now);
 * report 153: Put out Mail Dispatcher in its place while it is put away; G1245: Move Vine Radio,
 * or Put out Vine Radio once you own it.
 */
function fixtureBannerActions(engine) {
  const rows = MOVABLE_FIXTURE_IDS.filter((id) => fixtureTarget(engine, id)).map((id) => ({
    label: fixtureText(id).banner,
    title: fixtureText(id).bannerTitle,
    attrs: { 'data-home-fixture': id, ...(id === 'dispatcher' ? { 'data-home-dispatcher': 'select' } : {}) },
    onClick: () => {
      if (selectFixture(engine, id)) ui?.builder?.pop?.querySelector('button:not([disabled])')?.focus({ preventScroll: true });
    },
  }));
  if (onOwnHomeStreet() && dispatcherAway(cult)) {
    rows.push({
      label: DISPATCHER_TEXT.putOut,
      title: DISPATCHER_TEXT.putOutTitle,
      attrs: { 'data-home-fixture': 'dispatcher', 'data-home-dispatcher': 'put-out' },
      onClick: () => putOutHomeDispatcher(engine),
    });
  }
  if (onOwnHomeStreet() && !radioOut(cult) && ownsRadio(engine)) {
    rows.push({
      label: RADIO_TEXT.putOut,
      title: RADIO_TEXT.putOutTitle,
      attrs: { 'data-home-fixture': 'radio', 'data-home-radio': 'put-out' },
      onClick: () => putOutHomeRadio(engine),
    });
  }
  return rows;
}

/**
 * GATESIGN2 (Austin 2026-10-31: "the 2 different poles look silly. Let's combine and just put
 * the top one as, Back to Ur"): the home street's one signpost, Tiny Speck's street signpost
 * (street-render oneArmSignpost) where the friends' signpost stands (locations/home.js
 * 212-218, home-street-fixtures signpostX). Its top arm, at a street signpost's first slot
 * (246 px post), says Back to Ur and points left, toward the world: Enter on it takes you back
 * to the street you came from, as the code-drawn World Gate did. Online the friends' arms hang
 * below it (home-street-mp-feature drawSignpost, its 200 px slots), so they never cross. The
 * original had no gate: you left through the Imagination menu (ImgMenuHome.as,
 * ImgMenuBackToWorld.as), whose Back to world the hub keeps.
 */
function makeHomeSignpost(engine, arm = WAY_OUT_ARM) {
  const post = oneArmSignpost(engine.PIXI, arm, { left: true });
  post._worldHitW = WAY_OUT_HIT.w;
  post._worldHitH = WAY_OUT_HIT.h;
  // FRIENDPOST: the Enter hint sits over the post's top, clear of its arms (game.js, as a street post's T hint).
  post._promptLift = SIGN_PROMPT_LIFT;
  post.label = 'home-signpost';
  // The profile's diorama writes the arm's words itself (js/home-layout.js HOME_LAYOUT_TEXTS).
  for (const board of post.signBoards || []) if (board.label) board.label.homeLayoutText = 'way_out';
  return post;
}

/** World px over the post's foot where its hint's bottom sits: the post's top (246 at 0.8) and 10 more, as a street post's T hint. */
export const SIGN_PROMPT_LIFT = Math.round(246 * 0.8 + 10);

/** The top arm's words. */
export const WAY_OUT_ARM = 'Back to Ur';
/**
 * While the tutorial leads home's way out back to Gentle Island (game.js homeContext wayOut.island): the arm
 * names the island, as a street signpost names where it leads, and its target says Return to Gentle Island,
 * the Home window's button (js/newxp.js ISLAND_WAY; chat 2026-12-20, a new player looking for the way back).
 */
export const WAY_OUT_ISLAND = Object.freeze({ arm: 'Gentle Island', label: 'Return to Gentle Island' });

/**
 * The way out's hit box: the post and its top arm. The friends' arms' own box (home-street-mp-feature)
 * is smaller and stops under the top arm, so a click there picks a friend and the top arm the way out.
 */
export const WAY_OUT_HIT = Object.freeze({ w: 140, h: 210 });

/** PURE: the way out's target words: Back to Ur, its tip the street it leads to and its hub ({ label, hubName }). */
export function wayOutTarget(way = {}) {
  const label = String(way?.label || '').trim();
  const hub = String(way?.hubName || '').trim();
  return {
    label: way?.island ? WAY_OUT_ISLAND.label : WAY_OUT_ARM,
    arm: way?.island ? WAY_OUT_ISLAND.arm : WAY_OUT_ARM,
    subtitle: label ? `${label}${hub && hub !== label ? `, ${hub}` : ''}` : 'Back out into the world',
  };
}

function spawnStreetTargets(engine) {
  const { PIXI } = engine;
  const layout = homeStreetLayout(cult);
  const bg = scene?.background;
  const unread = Number(engine.homeContext?.().unread) || 0;
  // #1276: the street's Mailbox (js/mailbox-art.js), mailboxRight, wobbling while mail waits (npc_mailbox.js doIdle).
  const mailbox = createMailboxSprite(PIXI, { facing: -1, clip: homeMailboxClip(unread) });
  // PORCH: where you moved it, else the house's sign corner.
  mailbox.x = Math.round(fixtureWorldX('mailbox') ?? bg?.houseSignX ?? layout.houseX - 260);
  mailbox.y = STREET_GROUND_Y;
  mailbox.zIndex = 30;
  engine.entityLayer.addChild(mailbox);
  const mailTarget = engine.register({
    classId: 'npc_mailbox',
    // The original's name (npc_mailbox.js 3-5); the encyclopedia's joke name with a one in brackets read as a count of mail.
    label: 'Mailbox',
    subtitle: unread ? `${unread} unread message${unread === 1 ? '' : 's'}` : 'Your very own mail',
    sprite: mailbox,
    state: { unread },
  });
  // The house already paints its front door; this is its hit area, from the ground up to the door's top.
  const doorX = bg?.houseDoorX ?? layout.houseX;
  const door = new PIXI.Graphics();
  const doorH = Math.max(150, -(bg?.houseDoorTop ?? -150));
  door.rect(-46, -doorH, 92, doorH).fill({ color: 0xffffff, alpha: 0.001 });
  door.x = doorX;
  door.y = STREET_GROUND_Y;
  door.zIndex = 9;
  engine.entityLayer.addChild(door);
  const doorTarget = engine.register({
    classId: 'home_door',
    label: 'Your House',
    subtitle: 'The indoor half of home',
    sprite: door,
    // #953: the door is a hit area the house paints, so the chooser shows Tiny Speck's own way in
    // (TSEngineAssets enter_home_door.png, the loading card's picture).
    chooserIcon: HOME_DOOR_PICTURE,
    state: { room: 'street' },
  });
  const ctx = engine.homeContext?.() || {};
  // GATESIGN: the street you came from (else your arrival street), as returnFromHome goes.
  const way = ctx.wayOut || { label: ctx.returnLabel || '', hubName: '' };
  const words = wayOutTarget(way);
  const gate = makeHomeSignpost(engine, words.arm);
  gate.x = signpostX(layout);
  gate.y = STREET_GROUND_Y + 2;
  gate.zIndex = 20;
  engine.entityLayer.addChild(gate);
  const gateTarget = engine.register({
    classId: 'home_return_marker',
    label: words.label,
    subtitle: words.subtitle,
    sprite: gate,
    state: { returnLabel: way.label || '', returnHub: way.hubName || '' },
  });
  // FRIENDPOST: hovering the arm says where it leads.
  for (const b of gate.signBoards || []) b.tip = way.label ? `Back to ${way.label}` : '';
  return { mailbox: mailTarget, door: doorTarget, gate: gateTarget };
}

// ---------------------------------------------------------------------------
// The house's Customize window (G796)
// ---------------------------------------------------------------------------

export const HOUSE_CUSTOMIZE_VERB = 'customize_house';
let houseDemoDone = false;
let housePanelDemoDone = false;

/**
 * QA (home demos): &homehouse=<chassis> builds that house once, free (&homehouseconfig=part:n,...
 * picks parts, &homehousefacing=right turns it round), on the home street or in the house (#1081: its roof top).
 */
function qaHouse(engine) {
  if (houseDemoDone) return;
  const id = String(engine.param?.('homehouse') || '');
  if (!id) return;
  houseDemoDone = true;
  const config = {};
  for (const pair of String(engine.param?.('homehouseconfig') || '').split(',')) {
    const [k, v] = pair.split(':');
    if (k && v) config[k.trim()] = Number(v);
  }
  const base = houseOf(id);
  engine.setHomeHouse?.({ chassis: base.chassis, config: { ...base.config, ...config }, facingRight: engine.param?.('homehousefacing') === 'right' });
}
/** ChassisManager scaleVP: the street is framed beside the docked window (WIDTH_OF_CONFIG_UI). */
const HOUSE_UI_W = 390;
let houseLook = null;

/** The house your home keeps (its last chosen style: the Customize window's styles and parts). */
function ownHouse(engine) {
  const ctx = engine.homeContext?.() || {};
  return houseOf(ctx.house || ctx.style || 'meadow');
}

/**
 * Your one house style as it stands on your home street (and on your Quarter lot, quarter-feature
 * drawnHouse; Austin 2026-12-05): your lot's own house when you picked it in Customize your house
 * (homeContext `lotHouse`, kept by quarter-feature), else the house your home keeps.
 */
function shownOwnHouse(engine) {
  const ctx = engine.homeContext?.() || {};
  return shownHouse(ctx.house || houseOf(ctx.style || 'meadow'), ctx.lotHouse, ctx.style || 'meadow');
}

/** G1178: the window is docked on a phone and the street fits beside it (engine.setStageDock). */
let houseDocked = false;

/**
 * Frame the house beside the window (the client scrolled the view so the house sat clear of it).
 * On a phone the street already fits the room beside the docked window, so the house is centred.
 */
function lookAtHouse(engine) {
  const p = engine?.player;
  // #1046: opened on your Quarter lot, the window has no home-street house to frame.
  if (houseAway || !p || typeof engine.setCameraLook !== 'function') return;
  const h = shownOwnHouse(engine);
  const { bounds } = houseLot(h.chassis, h.config, h.facingRight);
  const x = homeStreetLayout(cult).houseX;
  const dx = Math.round(x - p.x - (houseDocked ? 0 : HOUSE_UI_W / 2));
  const dy = Math.round(STREET_GROUND_Y + (bounds.t + bounds.b) / 2 - p.y + (engine.camera?.h || 408) * 0.25);
  houseLook = { x: dx, y: dy, engine };
  engine.setCameraLook(dx, dy);
}

function releaseHouseLook() {
  if (!houseLook) return;
  const { engine } = houseLook;
  const now = engine?.cameraLook;
  if (now && now.x === houseLook.x && now.y === houseLook.y) engine.setCameraLook(0, 0);
  houseLook = null;
}

/**
 * #1046: the window opened from your own Quarter lot (quarter-feature's Change your house), not your home
 * street: { onChange() } redraws the lot after each change. Null when it was opened at home.
 */
let houseAway = null;

/**
 * furniture_chassis.js verbs.customize -> furniture_upgrade_start (every style with its config,
 * all free here); the client opened ChassisManager on it. Each change is drawn at once on the
 * street round it (ChassisManager previewed every change in place, on the local itemstack).
 * Austin 2026-12-11: the changes are tries, shown only to you (engine.tryHomeHouse), and kept once when
 * the window shuts (Save changes, the close button, Esc): one save, one change for visitors, as Glitch
 * sent one furniture_set_user_config on Save (ChassisManager.as 416-428). Cancel keeps nothing and sends
 * nothing (closeAndDiscard 267-282).
 * #1046: `away` ({ onChange }) opens it from your Quarter lot too (the same window, the same one house
 * style: the home street and the lot both change); the lot is redrawn by onChange.
 */
export function openHouseCustomize(engine, { away = null } = {}) {
  if (!away && (!onOwnHomeStreet() || !engine.homeContext?.().inHome)) {
    engine.toast?.('You can change your house on your home street.', 2400);
    return false;
  }
  if (mode) setMode(engine, null);
  if (housePickerOpen()) closeHousePicker();
  const changed = () => houseAway?.onChange?.();
  // Lane roofkeep: the stacks lie against the house as it stands before the window opens.
  layHomeStacks(engine);
  const was = ownHouse(engine);
  const ok = openHousePicker({
    getHouse: () => ownHouse(engine),
    apply: (next, what) => {
      const result = applyHouse(engine, next, what);
      if (result?.ok) changed();
      return result;
    },
    changed: () => !sameHouse(ownHouse(engine), was),
    // Austin 2026-12-04: your Quarter lot's own house as a style (quarter-feature quarterHouseCard), only while
    // you hold the lot. Austin 2026-12-05: whichever you pick shows on your home street and on your lot alike.
    lotCard: () => engine.query?.('quarterHouseCard', engine) || null,
    setLotHouse: (show) => Promise.resolve(engine.query?.('quarterHouseShown', show, engine)).then(() => {
      publishHouse(engine);
      lookAtHouse(engine);
      refreshHousePicker();
      homePictureStale(engine, 'house');
      changed();
    }),
    // Tier 5 Architect of Ur: select Quarter / POL house exteriors without needing a Quarter lot.
    labLotCards: () => {
      if (!labQuarterHouseAllowed(testerLabUnlockedTier(engine))) return [];
      const cur = engine.homeContext?.()?.lotHouse;
      const curSprite = cur?.lab === true ? cur.sprite : '';
      return labQuarterHouseChoices().map((c) => ({ ...c, on: curSprite === c.sprite }));
    },
    setLabLotHouse: (sprite) => {
      if (sprite && !labQuarterHouseAllowed(testerLabUnlockedTier(engine))) return false;
      engine.setHomeLotHouse?.(sprite ? { lab: true, sprite } : null);
      publishHouse(engine);
      lookAtHouse(engine);
      refreshHousePicker();
      homePictureStale(engine, 'house');
      changed();
      return true;
    },
    onClose: ({ discard = false } = {}) => {
      const away = houseAway;
      endHouseTry(engine, was, { keep: !discard });
      if (discard) away?.onChange?.();
      releaseHouseLook();
      houseAway = null;
      engine.setData?.('homeHousePicker', '0');
      if (!away) stageAgain();
    },
    // G1178 (#625): on a phone the window docks (a sheet at the bottom upright, a column at the
    // left sideways) and the street zooms out to fit the house in the room left, as ChassisManager
    // scaleVP fitted the viewport beside its configger.
    onDock: (dock) => {
      houseDocked = Boolean(dock);
      engine.setStageDock?.(dock);
      engine.setData?.('homeHouseDock', dock ? `${dock.side}:${dock.css}` : '');
      if (dock) lookAtHouse(engine);
    },
  });
  if (ok) {
    houseAway = away;
    houseTries = 0;
    // Lane roofkeep: the house the window opened on is the one kept until it shuts.
    houseTryBase = was;
    engine.setData?.('homeHouseTries', '0');
    engine.setData?.('homeHousePicker', away ? 'lot' : '1');
    if (!away) stageAgain();
    lookAtHouse(engine);
  }
  return ok;
}

/** HOUSE ZOOM (#1854): the window opened or shut, so the stage is measured again (the scene's `fitZoom`). */
function stageAgain() {
  try { window.dispatchEvent(new Event('resize')); } catch { /* no window (tests) */ }
}

/** QA: Customize tries since the window opened (canvas homeHouseTries). */
let houseTries = 0;

/** PURE: the same house (style, parts and facing)? */
export function sameHouse(a, b) {
  const x = houseOf(a);
  const y = houseOf(b);
  return x.chassis === y.chassis && x.facingRight === y.facingRight && JSON.stringify(x.config) === JSON.stringify(y.config);
}

/**
 * A Customize try: drawn on the street round the house, the window and the canvas data, kept by nothing
 * (engine.tryHomeHouse; an engine without it keeps it at once, as before).
 */
function applyHouse(engine, next, what) {
  const result = engine.tryHomeHouse ? engine.tryHomeHouse(next) : engine.setHomeHouse?.(next);
  if (!result?.ok) return result;
  // Lane roofkeep: a try is drawn only; the stacks keep the house they lie on (layHomeStacks).
  if (engine.tryHomeHouse) houseTrying = true;
  houseTries += 1;
  engine.setData?.('homeHouseTries', String(houseTries));
  engine.refreshHomeScene?.();
  publishHouse(engine);
  lookAtHouse(engine);
  refreshHousePicker();
  return result;
}

/**
 * The window shut (Austin 2026-12-11): keep the last try once (`keep`), or drop it (Cancel). Only a house
 * that ends up different from the one the window opened on is saved and sent to visitors.
 */
function endHouseTry(engine, was, { keep = true } = {}) {
  houseTrying = false;
  houseTryBase = null;
  if (!engine.endHomeHouseTry) return null;
  const result = engine.endHomeHouseTry({ keep });
  // Lane roofkeep: the house kept takes what lay on the house before (Cancel: the same house, nothing moves),
  // and online the shared stacks where you stand.
  layHomeStacks(engine);
  carrySharedHere(engine);
  if (result?.changed) {
    if (result.house.chassis !== houseOf(was).chassis) engine.pushActivity?.(`Your house is now a ${houseLabel(result.house)}.`);
    // G1284: ChassisManager.as 552 took the home's picture again after a house change.
    homePictureStale(engine, 'house');
  }
  engine.setData?.('homeHouseKept', result?.changed ? 'saved' : keep ? 'same' : 'cancelled');
  engine.refreshHomeScene?.();
  publishHouse(engine);
  return result;
}

/** QA: the house as data on the canvas (homeHouse "chassis|part:n,...|left"). */
function publishHouse(engine) {
  const h = shownOwnHouse(engine);
  engine.setData?.('homeHouse', `${h.chassis}|${Object.entries(h.config).map(([k, v]) => `${k}:${v}`).join(',')}|${h.facingRight ? 'right' : 'left'}`);
}

// ---------------------------------------------------------------------------
// Furniture views
// ---------------------------------------------------------------------------

/**
 * I394 QA: `?autostart=1&fresh=1&homedemo=decorate&homeanimdemo=1` gives the demo room's lamps their
 * animated styles (Lava Lamp, Firefly Jar Floor Lamp, Firefly Jars) and sets down a Fish Tank Coffee
 * Table, a Fish Tank, a Disco Ball, a Cyanosphere LCD, a Spaceship Cabinet and a plain Fireplace. Add
 * &furnanimreduced=1 for reduced motion. `groddleFurnitureAnim()` (and canvas data furnAnim) says
 * what plays: pieces, playing, sheets held, loads, frees and each piece's frame.
 */
export const ANIM_DEMO = Object.freeze([
  ['furniture_tablelamp', '188'],
  ['furniture_floorlamp', '355'],
  ['furniture_ceilinglamp', '424'],
  ['furniture_coffeetable', '194', 640],
  ['furniture_roomdeco', '193', 150],
  ['furniture_ceilingdeco', '190', 640],
  ['furniture_walldeco', '191', 830, 430],
  ['bag_furniture_cabinet', '307', 980],
  // animitems: a plain Fireplace, its hearth flickering (the base SWF's 22 frames, key furniture_fireplace/base).
  ['furniture_fireplace', '', 1180],
]);

/**
 * #1060 QA: `?autostart=1&fresh=1&homedemo=decorate&homelampdemo=1` (with &timedemo=day or night)
 * styles the demo room's lamps and hangs more, each drawing its lit frame (js/lamp-lit.js).
 */
export const LAMP_DEMO = Object.freeze([
  ['furniture_floorlamp', '83'],
  ['furniture_tablelamp', '492'],
  ['furniture_ceilinglamp', '84'],
  ['furniture_ceilinglamp', '596', 560],
  ['furniture_ceilinglamp', '86', 860],
  ['furniture_floorlamp', '597', 470],
  ['furniture_floorlamp', '535', 760],
  ['furniture_walllamp', '542', 330, 430],
  ['furniture_walllamp', '145', 640, 430],
]);

/** #1060 QA: `&homelampdemo=ceiling`, four ceiling lamps lit (the Rook Claw at its placed size); `&lampunlit=1` draws them unlit to compare. */
export const LAMP_DEMO_CEILING = Object.freeze([
  ['furniture_ceilinglamp', '84'],
  ['furniture_ceilinglamp', '596', 430],
  ['furniture_ceilinglamp', '661', 640],
  ['furniture_ceilinglamp', '86', 860],
]);

function furnishLampDemo(engine) {
  setLampLit(engine.param?.('lampunlit') !== '1');
  const list = engine.param?.('homelampdemo') === 'ceiling' ? LAMP_DEMO_CEILING : LAMP_DEMO;
  globalThis.groddleLampLit = () => [...(scene?.furnitureViews?.values() || [])].filter((box) => box.lit && !box.lit.destroyed).map((box) => box.lit.texture?.label || box.lit.texture?.source?.label || 'lit');
  if (!decor.placed.some((row) => pieceArt(row.classTsid, row.upgradeId)?.lit)) {
    for (const [classTsid, upgradeId, x, y] of list) {
      let row = x == null ? decor.placed.find((r) => r.classTsid === classTsid && !r.upgradeId) : null;
      if (!row) {
        decor.storage[classTsid] = (decor.storage[classTsid] || 0) + 1;
        row = placeFurniture(decor, engine.inv, classTsid, y == null ? { x } : { x, y }, { from: 'storage' }).item;
      }
      if (row) row.upgradeId = upgradeId;
    }
    engine.save?.();
  }
  renderFurniture(engine);
}

/**
 * #1539 QA: `?autostart=1&fresh=1&resetgame=1&questoffer=off&homedemo=decorate&homelampdemo=1&switchdemo=1`: a Light
 * Switch on the wall wired to the room's floor lamps (`&switchdemo=bare` leaves it unwired, to wire by hand).
 */
function furnishSwitchDemo(engine) {
  if (!decor.placed.some(isLightSwitch)) {
    const res = placeFurniture(decor, engine.inv, LIGHT_SWITCH_CLASS, { x: 150, y: 420 }, { from: 'storage' });
    if (res.item && engine.param?.('switchdemo') !== 'bare') {
      for (const lamp of decor.placed.filter((row) => row.classTsid === 'furniture_floorlamp' && canWire(row))) toggleWire(res.item, lamp, decor.placed);
    }
    engine.save?.();
  }
  renderFurniture(engine);
}

function furnishAnimDemo(engine) {
  const reduced = engine.param?.('furnanimreduced');
  if (reduced != null) setFurnitureAnimReducedMotion(reduced === '1');
  globalThis.groddleFurnitureAnim = furnitureAnimState;
  if (!decor.placed.some((row) => FURNITURE_ANIM[`${row.classTsid}/${row.upgradeId}`])) {
    for (const [classTsid, upgradeId, x, y] of ANIM_DEMO) {
      let row = x == null ? decor.placed.find((r) => r.classTsid === classTsid && !r.upgradeId) : null;
      if (!row) {
        decor.storage[classTsid] = (decor.storage[classTsid] || 0) + 1;
        row = placeFurniture(decor, engine.inv, classTsid, y == null ? { x } : { x, y }, { from: 'storage' }).item;
      }
      if (row) row.upgradeId = upgradeId;
      // #1173: the plain Fireplace's hearth flickers only while its fire is lit.
      if (row && isFireplace(row)) setFireplaceLit(row, true);
    }
    engine.save?.();
  }
  renderFurniture(engine);
}

/**
 * #1173 QA: `?autostart=1&fresh=1&homedemo=decorate&homefiredemo=1` (with &timedemo=day or night) clears the
 * demo room and sets down Fireplaces in a row, lit: every style (`1`), or the styles listed
 * (`homefiredemo=269,413,713`; `plain` the plain one). &homefirelit=0 leaves them out. Grow the room with
 * &homesegments=N for more than four or five. `groddleFireplaces()` (QA) lists each placed Fireplace: id,
 * style, lit, the fire drawn (ts: Tiny Speck's, 708: the Tabletop Fire) and whether its loop plays.
 */
export const FIRE_DEMO_STYLES = Object.freeze(['', '269', '395', '413', '713', '714', '715', '716', '717', '719', '720', '721']);

function furnishFireDemo(engine) {
  const want = String(engine.param?.('homefiredemo') || '');
  const styles = want === '1' ? FIRE_DEMO_STYLES : want.split(',').map((k) => (k === 'plain' ? '' : k.trim())).filter((k) => FIRE_DEMO_STYLES.includes(k));
  const lit = engine.param?.('homefirelit') !== '0';
  globalThis.groddleFireplaces = () => fireplacesState(engine);
  for (const row of [...decor.placed]) if (placedItem(decor, row.id)) pickUpFurniture(decor, row.id);
  let x = 40;
  for (const upgradeId of styles) {
    const w = furnitureSize('furniture_fireplace', upgradeId).w;
    x += Math.round(w / 2) + 70;
    decor.storage.furniture_fireplace = (decor.storage.furniture_fireplace || 0) + 1;
    const row = placeFurniture(decor, engine.inv, 'furniture_fireplace', { x }, { from: 'storage' }).item;
    if (row) {
      if (upgradeId) row.upgradeId = upgradeId;
      row.lit = lit;
    }
    x += Math.round(w / 2);
  }
  engine.save?.();
  renderFurniture(engine);
}

/**
 * #1189 QA (solo): `&homecampfire=1` in your treehouse (?qa=treehouse-inside) or your house sets a lit Camp Fire Pit
 * out in the yard once (a Fireplace from storage in its Camp Fire Pit style, carried out by its own verb), at the
 * yard's end by the room, or at world x N with `&homecampfire=N`; `&homecampfirelit=0` leaves it out.
 * `groddleCampfire` (QA): list() the room's Camp Fire Pits ({ id, x, y, yard, lit, light, art }: art in page px),
 * carry(id, out) the verb, yard() the yard's span (room x) and x0 the room's world x.
 */
let campfireDemoDone = '';
function campfireDemo(engine) {
  const ask = engine.param?.('homecampfire');
  const yard = furnitureYard();
  globalThis.groddleCampfire = {
    list: () => decor.placed.filter((row) => isFireplace(row) && row.upgradeId === '720').map((row) => {
      const box = scene?.furnitureViews?.get(row.id);
      const f = canvasFrame(engine);
      const b = box?.art && !box.art.destroyed ? box.art.getBounds() : null;
      return { id: row.id, x: row.x, y: row.y, yard: isYardPiece(row), lit: fireplaceLit(row), light: box?.homeLight ? box.homeLight.strength : 0, outdoorLight: Boolean(box?.homeLight?.outdoor), fire: box?.fire && !box.fire.destroyed ? box.fire.fireKind : null, art: b && f ? { x: Math.round(f.rect.left + b.x / f.k), y: Math.round(f.rect.top + b.y / f.k), w: Math.round(b.width / f.k), h: Math.round(b.height / f.k) } : null };
    }),
    carry: (id, out = true) => carryYardPiece(engine, id, out),
    menu: (id) => {
      const row = placedItem(decor, id);
      return row ? [...pieceLightRows(engine, row), ...pieceYardRows(engine, row)].map((r) => r.label) : null;
    },
    yard: () => furnitureYard(),
    x0: () => roomX0(),
  };
  // #1189 QA: every piece out in the yard ({ id, classTsid, upgradeId, indoorStyle, x, y, art: page px }), the
  // tray's yard state ('' / 'over' / 'full', also canvas data-home-tray-yard) and the yard's span (room x).
  globalThis.groddleYard = {
    list: () => decor.placed.filter(isYardPiece).map((row) => {
      const box = scene?.furnitureViews?.get(row.id);
      const f = canvasFrame(engine);
      const b = box?.art && !box.art.destroyed ? box.art.getBounds() : null;
      return { id: row.id, classTsid: row.classTsid, upgradeId: row.upgradeId || '', indoorStyle: row.indoorStyle ?? null, x: row.x, y: row.y, light: box?.homeLight ? box.homeLight.strength : 0, outdoorLight: Boolean(box?.homeLight?.outdoor), art: b && f ? { x: Math.round(f.rect.left + b.x / f.k), y: Math.round(f.rect.top + b.y / f.k), w: Math.round(b.width / f.k), h: Math.round(b.height / f.k) } : null };
    }),
    tray: () => trayYard,
    yard: () => furnitureYard(),
    x0: () => roomX0(),
    /** Page px of room x `rx` at the yard's ground (for a drag). */
    pagePoint: (rx, dy = -20) => {
      const yd = furnitureYard();
      return yd ? clientPoint(engine, rx + roomX0(), yd.y + dy) : null;
    },
  };
  if (!ask || !yard || campfireDemoDone === `${scene?.treehouse ? 'tree' : 'house'}`) return;
  campfireDemoDone = scene?.treehouse ? 'tree' : 'house';
  let row = decor.placed.find((r) => isFireplace(r) && r.upgradeId === '720');
  if (!row) {
    decor.storage.furniture_fireplace = (decor.storage.furniture_fireplace || 0) + 1;
    row = placeFurniture(decor, engine.inv, 'furniture_fireplace', { x: placementRoom(decor).start + 200 }, { from: 'storage' }).item;
    if (!row) return;
    row.upgradeId = '720';
  }
  setFireplaceLit(row, engine.param?.('homecampfirelit') !== '0');
  const at = Number(ask);
  if (!isYardPiece(row)) carryYardPiece(engine, row.id, true);
  if (Number.isFinite(at) && ask !== '1') moveFurniture(decor, row.id, { x: at - roomX0(), yard });
  engine.save?.();
  renderFurniture(engine);
}

/** #1173 QA: each Fireplace drawn in the room on show and its fire. */
const fireplacesState = (engine = null) => [...(scene?.furnitureViews?.entries() || [])].map(([id, box]) => {
  const row = placedItem(decor, id);
  if (!isFireplace(row) || box.destroyed) return null;
  const anim = box.fire?.children?.[0]?.furnitureAnim || null;
  const art = box.art && !box.art.destroyed ? box.art.getBounds() : null;
  const fire = box.fire && !box.fire.destroyed ? box.fire.getBounds() : null;
  // Client px (the page's), as canvasFrame measures the canvas.
  const f = engine ? canvasFrame(engine) : null;
  const rect = (b) => (b && f ? { x: Math.round(f.rect.left + b.x / f.k), y: Math.round(f.rect.top + b.y / f.k), w: Math.round(b.width / f.k), h: Math.round(b.height / f.k) } : null);
  return { id, upgradeId: row.upgradeId || '', lit: fireplaceLit(row), fire: fire ? box.fire.fireKind : null, front: Boolean(box.fire?.front), playing: Boolean(anim?.layer && anim.spr?.renderable === false), light: box.homeLight ? box.homeLight.strength : 0, art: rect(art), fireRect: rect(fire) };
}).filter(Boolean);

/**
 * The shown item's centre over a Storage Display Box's foot: bag_furniture_sdb.js getExtraConfig
 * 909-930 puts it 26 px over the SWF stage's bottom (delta_y -26, center_view, width 34); the art
 * is drawn from its own bottom, the base SWF's 12 px under that point (render.py --base), an
 * upgrade's art.foot. Was -35, 3 px low.
 */
export const SDB_ITEM_DY = -26;
export const SDB_BASE_FOOT = -12;
/** bag_furniture_sdb.js getExtraConfig 926: the shown item is drawn `width: 34`. */
export const SDB_ITEM_WH = 34;

/**
 * #314 (a Wine of the Dead squashed into a blob): the scale that fits a w x h icon into the
 * SDB_ITEM_WH box keeping its shape, as the client's ItemIconView did with a given wh
 * (glitch-client ItemIconView.as 315-321: the longer side becomes wh). 1 while the size is unknown.
 */
export function displayIconScale(w, h, wh = SDB_ITEM_WH) {
  const long = Math.max(Number(w) || 0, Number(h) || 0);
  return long > 0 ? wh / long : 1;
}

function displayIconY(item, upgradeId = item.upgradeId) {
  const foot = Number(pieceArt(item.classTsid, upgradeId)?.foot);
  return SDB_ITEM_DY + (Number.isFinite(foot) ? foot : SDB_BASE_FOOT);
}

/** #1152: a light switched Off with no unlit frame of its own (a fire, a screen, a one-frame lamp) is drawn a little dimmer. */
const OFF_LIGHT_TINT = 0xa9a6b4;

/**
 * #1152 (ours, I413): where a piece's underside is, as a share of its art's height from the top: the end of
 * the lowest solid run down the art's middle column (a shelf's lowest board, not its end brackets; a box's
 * bottom). Read once per picture from its pixels; 1 (the art's bottom) until it is read or where it cannot be.
 */
const undersides = new Map();
function undersideOf(tx) {
  const src = tx?.source;
  const res = src?.resource;
  const key = src?.uid != null ? `${src.uid}:${tx.frame?.x},${tx.frame?.y}` : null;
  if (!key) return 1;
  if (undersides.has(key)) return undersides.get(key);
  let at = 1;
  try {
    const k = (res.width || src.pixelWidth || src.width) / src.width;
    const f = tx.frame;
    const h = Math.max(1, Math.round(f.height * k));
    const c = document.createElement('canvas');
    c.width = 3;
    c.height = h;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(res, (f.x + f.width / 2) * k - 1, f.y * k, 3, h, 0, 0, 3, h);
    const px = g.getImageData(1, 0, 1, h).data;
    for (let y = h - 1; y >= 0; y--) {
      if (px[y * 4 + 3] > 96) {
        at = (y + 1) / h;
        break;
      }
    }
  } catch { at = 1; }
  undersides.set(key, at);
  return at;
}

/**
 * #1152 (ours, I413): an under-shelf light's fixture by day and night: a thin dark bar under the piece's
 * underside, with a warm line along it while the light is on (brighter at a higher level). The light's
 * source (box.homeLight.fy) sits on the same underside.
 */
function drawUnderShelfFixture(PIXI, box, spr, level, w) {
  const len = Math.max(20, Math.round(w * 0.74));
  const g = new PIXI.Graphics();
  g.label = 'under-shelf-light';
  g.eventMode = 'none';
  g.roundRect(-len / 2, -2, len, 3.5, 1.75).fill({ color: 0x3b3430, alpha: 0.9 });
  if (level > 0) g.roundRect(-len / 2 + 3, 1.2, len - 6, 1.4, 0.7).fill({ color: 0xffe6bc, alpha: 0.45 + 0.55 * level });
  g.x = spr.x;
  box.addChild(g);
  box.underLight = g;
  const place = () => {
    if (g.destroyed || spr.destroyed) return;
    const fy = undersideOf(spr.texture);
    const h = Math.abs(spr.height);
    g.y = spr.y - spr.anchor.y * h + fy * h;
    if (box.homeLight?.kind === 'strip') box.homeLight.fy = fy;
  };
  if (isLoaded(spr.texture)) place();
  else {
    g.y = spr.y;
    onLoaded(spr.texture, place);
  }
  return g;
}

function furnitureView(PIXI, item) {
  // G358: an upgraded piece (or the style the picker previews on it) draws its upgrade's frame.
  const upgradeId = upgradePreview?.id === item.id ? upgradePreview.upgradeId : item.upgradeId;
  const art = pieceArt(item.classTsid, upgradeId);
  const s = pieceScale(item.classTsid, upgradeId);
  const box = new PIXI.Container();
  const isPortraitFrame = item.classTsid === SNAP_FRAME_CLASS && frameOrientation(item) === 'portrait';
  const screenAngle = isRoomDividerScreen(item.classTsid, upgradeId) ? cleanScreenAngle(item.angle) : 0;
  let slanted = null;
  let spr;
  if (isPortraitFrame) {
    // I510: crisp vertical Portrait Snap Photo Frame matching Glitch's dark navy 5px border + warm cream 10px matte.
    const geo = snapFrameGeometry(upgradeId, 'portrait');
    const frame = new PIXI.Graphics();
    frame.label = 'snap-frame-portrait';
    frame.rect(-geo.artW / 2, -geo.artH, geo.artW, geo.artH).fill(0x020636);
    frame.rect(-geo.artW / 2 + 5, -geo.artH + 5, geo.artW - 10, geo.artH - 10).fill(0xfffaf2);
    frame.rect(-geo.snapW / 2 - 1, -geo.artH + geo.border - 1, geo.snapW + 2, geo.snapH + 2)
      .stroke({ width: 1, color: 0x000000, alpha: 0.14 });
    spr = frame;
    box.frameOrientation = 'portrait';
  } else {
    // #1539: a Light Switch shows its lever up while any light it works is on, on the plate it wears (#1755).
    const plate = isLightSwitch(item) ? shownPlateOf(item) : null;
    const path = plate ? (switchIsOn(item, decor?.placed, switchBuiltIn(item, decor?.placed)) ? plate.on : plate.off) : art.path;
    const tex = textureFromUrl(path);
    // #1553: heal a WebKit-shrunk @3x furniture texture against its known logical art size.
    if (path === art.path && art.w > 0 && art.h > 0) verifyTextureSize(tex, art.w, art.h);
    spr = new PIXI.Sprite(tex);
    spr.anchor.set(0.5, item.slot === 'ceiling' ? 0 : 1);
    const dir = (plate ? switchFacesRight(item) : item.facingRight) ? 1 : -1;
    if (screenAngle !== 0) {
      // #1380 (I507): 2.5D foreshortening + subtle vertical perspective skew, preserving Flip.
      spr.scale.set(dir * s * SCREEN_ANGLE_SCALE_X, s);
      if (spr.skew) spr.skew.y = dir * screenAngle * SCREEN_ANGLE_SKEW_Y;
      box.screenAngle = screenAngle;
    } else {
      spr.scale.set(dir * s, s);
    }
    // #1881 (ours, js/giant-crest-view.js): over the Tower's door a Giant's crest is drawn slanted with that wall.
    if (item.side && crestGiant({ classTsid: item.classTsid, upgradeId })) {
      slanted = { path: art.path, w: art.w, h: art.h, y: item.hangY ?? item.y, wallFoot: WALL_FOOT_Y, flip: dir < 0 };
      slantCrest(PIXI, spr, slanted);
    }
  }
  if (!isPortraitFrame) rimSolidParts(spr); // its drawn shadow takes no glow (js/rim-hard.js)
  box.addChild(spr);
  box.art = spr;
  // #1152 (ours, js/home-lights.js): the light's dimmer (Off draws it unlit, day and night) and a shelf's under-shelf light.
  const lightLevel = pieceLightLevel(item);
  const under = hasUnderLight(item);
  // #1173 (ours, js/home-fireplace.js): a Fireplace is lit or out; out, no fire, no flicker and no glow (its art as ever).
  const fireplace = isFireplace(item);
  const fireOn = fireplace && fireplaceLit(item);
  const switchedOff = !fireplace && lightLevel <= 0 && Boolean(ownLightOf({ classTsid: item.classTsid, upgradeId }));
  // #1060 (Austin 2026-12-08): a placed two-frame lamp draws its lit frame, as Glitch drew a placed
  // lamp's scene "1". The unlit art stays the piece's body (box.art: the pick, the hover outline, the
  // shadow); the lit frame lies on it, its glow reaching past.
  const lit = switchedOff ? null : attachLitFrame(PIXI, box, spr, art);
  if (lit && lightLevel < 1) {
    // #1152: dimmed, the lit frame lies part-clear over the unlit body (Low is mostly the unlit lamp).
    spr.renderable = true;
    lit.alpha = 0.3 + 0.7 * lightLevel;
  }
  if (switchedOff && !hasLitFrame(art)) spr.tint = OFF_LIGHT_TINT;
  // I394 (#1060): a style Glitch played as a loop (the Fish Tank Coffee Table, the firefly jars...) plays it.
  if (!switchedOff && (!fireplace || fireOn)) attachFurnitureAnim(PIXI, box, spr, item.classTsid, upgradeId);
  // #1173: a lit Fireplace's fire in its hearth (js/fireplace-view.js).
  if (fireOn) attachFireplaceFire(PIXI, box, spr, upgradeId, art);
  // Homes at night (ours, js/home-night.js, behind its flag): a piece that gives light says so, and a
  // window gets its night glass (hidden until the room darkens). #1173: a Fireplace only while lit.
  // #1189: a Camp Fire Pit out in the yard glows there (home-night's outdoor pool and halo).
  markHomeLight(PIXI, box, spr, item.classTsid, upgradeId, { level: fireplaceGlowLevel(item, lightLevel), under, outdoor: isYardPiece(item) });
  if (under) drawUnderShelfFixture(PIXI, box, spr, lightLevel, furnitureSize(item.classTsid, upgradeId).w);
  if (item.slot === 'ceiling') {
    const cord = new PIXI.Graphics();
    cord.rect(-1, -8, 2, 10).fill(0x5a4a3a);
    box.addChildAt(cord, 0);
  }
  if (item.slot === 'wall' || item.slot === 'floor') {
    const shadow = new PIXI.Graphics();
    const { w, h } = furnitureSize(item.classTsid, upgradeId, item);
    if (item.slot === 'floor' && !item.on) {
      shadow.ellipse(0, -2, w * 0.46, 7).fill({ color: 0x000000, alpha: 0.16 });
      if (screenAngle !== 0 && shadow.skew) shadow.skew.y = screenAngle * 0.1;
    }
    box.addChildAt(shadow, 0);
    if (item.slot === 'wall') {
      if (isPortraitFrame) {
        const silhouette = new PIXI.Graphics();
        silhouette.rect(-w / 2 + 4, -h + 6, w, h).fill({ color: 0x000000, alpha: 0.16 });
        box.addChildAt(silhouette, 0);
      } else {
        const silhouette = new PIXI.Sprite(textureFromUrl(isLightSwitch(item) ? shownPlateOf(item).off : art.path));
        anchorBottomCentre(silhouette, 'held');
        silhouette.scale.copyFrom(spr.scale);
        if (slanted) slantCrest(PIXI, silhouette, slanted);
        silhouette.tint = 0x000000;
        silhouette.alpha = 0.16;
        silhouette.x = 4;
        silhouette.y = 6;
        box.addChildAt(silhouette, 0);
      }
    }
  }
  // #1881: with its Giant's Icon in it, a crest glows.
  if (item.imbued === true && crestGiant({ classTsid: item.classTsid, upgradeId })) drawImbued(PIXI, box, { ...furnitureSize(item.classTsid, upgradeId, item), lean: slanted ? -0.12 : 0 });
  if (item.display?.classTsid) {
    // I428: a Book in a Display Box shows its own cover (the box keeps its words, home-storage displayTags).
    const own = copyIcon(item.display.classTsid, Array.isArray(item.display.tags) ? item.display.tags[0] : null);
    const icon = new PIXI.Sprite(textureFromUrl(own || ITEM_CATALOG[item.display.classTsid]?.icon || `assets/sprites/icons/${item.display.classTsid}.webp`));
    icon.anchor.set(0.5);
    // #314: fitted into the 34 px box, its shape kept; an icon still loading is fitted when it arrives.
    const fit = () => {
      if (!icon.destroyed) icon.scale.set(displayIconScale(icon.texture.width, icon.texture.height));
    };
    if (isLoaded(icon.texture)) fit();
    else {
      icon.scale.set(0);
      onLoaded(icon.texture, fit);
    }
    icon.y = displayIconY(item, upgradeId);
    icon.label = 'sdb-icon';
    box.addChild(icon);
    // G1287 (#669): no count on the box. Glitch drew only the item (bag_furniture_sdb.js getExtraConfig
    // 909-930) and named the count in the hover (Itemstack.as getTooltip 509-521): the subtitle here.
  }
  // #897: a Snap Frame's picture over its matte (js/snap-frame.js), when its Snap is still public.
  if (item.classTsid === SNAP_FRAME_CLASS) addFramedSnap(PIXI, box, item, upgradeId);
  box.x = item.x;
  box.y = item.y;
  // Nudgery III (ours, js/home-steward.js): a small decoration leans a few degrees about its middle.
  const tilt = Number(item.tilt) || 0;
  if (tilt) {
    const { h } = furnitureSize(item.classTsid, upgradeId);
    const mid = item.slot === 'ceiling' ? h / 2 : -h / 2;
    box.pivot.set(0, mid);
    box.y = item.y + mid;
    box.rotation = (tilt * Math.PI) / 180;
  }
  box.furnitureId = item.id;
  // #1891: how far forward a stack `depth` px deep is drawn on this piece, its line at room y `y` (game.js seatOnTop).
  box.topDrop = (y, depth) => stackTopDrop({ ...item, upgradeId }, y, depth);
  return box;
}

/**
 * #897: a Snap Frame's picture (HandleSpecialConfigsCmd.as do_TYPE_SNAP_FRAME 213-260): the 144 x 70
 * picture centred 50 px over the frame's point, never flipped with the frame, with the client's 1 px
 * inner shadow along its top (black1px90DegreesInner_DropShadowA, alpha .6). The site gives it only
 * while the Snap is public (framedSnapPicture: `frameOwner` names a visited house's owner, none your
 * own); otherwise the frame keeps its empty matte. The picture fills the box keeping its shape.
 * I342: the box is the frame's size's (snapFrameGeometry: Small, Medium, Large), and the part of the
 * picture it shows is the row's `fit` (Fit in the frame), so a visitor draws the owner's view.
 */
function addFramedSnap(PIXI, box, item, upgradeId = item.upgradeId) {
  const id = framedSnapId(item);
  if (!id) return;
  const holder = new PIXI.Container();
  const geo = snapFrameGeometry(upgradeId, frameOrientation(item));
  holder.label = 'snap-frame-picture';
  holder.y = geo.pictureDy;
  holder.eventMode = 'none';
  holder.snapGeo = geo;
  holder.snapFit = frameFit(item);
  // What the holder is for, so snap-frame-feature can ask again (the re-check, refreshFramedHolder).
  holder.snapOwner = item.frameOwner || 0;
  holder.snapAskId = id;
  box.addChild(holder);
  box.snapPicture = holder;
  refreshFramedHolder(holder, (h, pic) => paintFramedSnap(PIXI, h, pic));
}

/**
 * A frame's picture holder drawn for a site answer (framedSnapPicture): the picture, the hidden
 * note, or nothing (empty matte). Drawn again in place when a re-check answers differently.
 */
function paintFramedSnap(PIXI, holder, pic) {
  if (!holder || holder.destroyed) return;
  for (const child of holder.removeChildren()) child.destroy?.({ children: true });
  holder.snapHidden = false;
  holder.snapShown = null;
  holder.snapId = 0;
  if (!pic) return;
  const F = holder.snapGeo || snapFrameGeometry('');
  if (pic.hidden) {
    // Hidden by moderators (the site tells only the owner): the empty matte says why, in small words.
    holder.snapHidden = true;
    const why = new PIXI.Text({ text: SNAP_FRAME_TEXT.hidden, style: { fontFamily: WORLD_FONT_FAMILY, fontSize: 11, fontWeight: '700', fill: 0x6b5a66, align: 'center', wordWrap: true, wordWrapWidth: F.snapW - 16 } });
    why.resolution = 3;
    why.anchor.set(0.5);
    why.label = 'snap-frame-hidden';
    holder.addChild(why);
    return;
  }
  if (!pic.picture) return;
  const spr = new PIXI.Sprite(textureFromUrl(pic.picture));
  spr.anchor.set(0.5);
  // I342: covering the frame's box, at the row's fit (fitLayout: its zoom and which part shows).
  const fit = () => {
    if (spr.destroyed) return;
    const at = fitLayout(spr.texture.width, spr.texture.height, F, holder.snapFit);
    spr.scale.set(at.scale);
    spr.position.set(at.x, at.y);
  };
  if (isLoaded(spr.texture)) fit();
  else {
    spr.scale.set(0);
    onLoaded(spr.texture, fit);
  }
  const mask = new PIXI.Graphics().rect(-F.snapW / 2, -F.snapH / 2, F.snapW, F.snapH).fill(0xffffff);
  const shade = new PIXI.Graphics().rect(-F.snapW / 2, -F.snapH / 2, F.snapW, F.shadowPx).fill({ color: 0x000000, alpha: F.shadowAlpha });
  spr.mask = mask;
  holder.addChild(spr, mask, shade);
  holder.snapId = pic.id;
  holder.snapShown = pic;
}

/**
 * #1346: flip oblique dynamic-depth pieces (e.g. Floor Hurdle) between the front and back
 * furniture layers so the player stands behind the bar on one side and in front of it on the other.
 */
function syncDynamicFurnitureDepth(engine) {
  const items = scene?.dynamicDepthItems;
  if (!items?.length || !scene.furnitureLayer || !scene.furnitureFrontLayer) return;
  // #1377: while seated, seats-feature owns table/seat layering (avoid flipping a front table behind a seated player).
  if (engine?.playerSeat?.()) return;
  const p = engine?.player;
  const px = Number(p?.x);
  const py = Number(p?.y) - roomY0();
  const x0 = roomX0();
  const isBog = Boolean(scene.background?.bogApartment);
  const bogStyle = isBog ? (scene.bogStyle || activeBogStyleNow()) : null;
  const baseFloorY = scene.background?.apartment && !isBog ? APARTMENT.floorY : GROUND_Y;
  for (const item of items) {
    const view = scene.furnitureViews?.get(item.id);
    if (!view || view.destroyed) continue;
    const floorY = bogStyle ? bogNearestPod(bogStyle, item.x, item.y).floorY : baseFloorY;
    const front = mode === 'decorate'
      ? furnitureDrawsInFront(item)
      : (furnitureDepthFront(item, px, py, x0, floorY) ?? furnitureDrawsInFront(item));
    const target = front ? scene.furnitureFrontLayer : scene.furnitureLayer;
    if (view.parent !== target) target.addChild(view);
  }
}

/**
 * The room's two furniture holders in the entity layer: `back` under the avatars (wall, rug and
 * floor pieces) and `front` over them (ceiling pieces, FG_FURN), both in room x from `x`.
 */
function addFurnitureLayers(engine, x = 0, y = 0) {
  const { PIXI } = engine;
  const make = (zIndex, label) => {
    const layer = new PIXI.Container();
    layer.sortableChildren = true;
    layer.zIndex = zIndex;
    layer.label = label;
    layer.x = x;
    layer.y = y;
    // #1232 (game.js cullEntities): every piece is drawn in here, across the room; cull them each, never the holder by its x.
    layer.cullPieces = true;
    engine.entityLayer.addChild(layer);
    return layer;
  };
  return { back: make(FURNITURE_Z, 'home-furniture'), front: make(FURNITURE_FRONT_Z, 'home-furniture-front') };
}

/** Which of a room's two holders a piece goes in. */
function furnitureHolder(layers, item) {
  return furnitureDrawsInFront(item) && layers.front ? layers.front : layers.back;
}

/** I468: record the floor depth band z-slots on a room's furniture holders for `ordered = renderOrder(...)`. */
function setBandSlots(layers, ordered) {
  const slots = floorBandSlots(ordered);
  if (layers?.back) layers.back._bandSlots = slots;
  if (layers?.front) layers.front._bandSlots = slots;
  return slots;
}

function renderFurniture(engine) {
  if (!scene?.furnitureLayer) return;
  // #1189: a piece out in the yard stands on the ground of the yard shown now, clear of what stands there.
  yardEngine = engine;
  fitYardPieces(decor, furnitureYard());
  syncSwitchSides(decor);
  // The yard's fixed things (a Craftybot's delivery box) may be drawn just after the room: fitted again once, soon.
  if (scene.yardRefit !== true && decor.placed.some(isYardPiece)) {
    scene.yardRefit = true;
    const was = scene;
    setTimeout(() => {
      if (scene !== was || !fitYardPieces(decor, furnitureYard())) return;
      renderFurniture(engine);
      engine.save?.();
    }, 400);
  }
  const { PIXI } = engine;
  const layers = { back: scene.furnitureLayer, front: scene.furnitureFrontLayer };
  // I468: keep any floor-band stack slots alive across a furniture redraw and update their zIndex below.
  const bandKeep = [];
  for (const layer of [layers.back, layers.front]) {
    if (!layer) continue;
    for (const child of [...layer.children]) {
      if (child?.label === 'home-stack-band') {
        layer.removeChild(child);
        if (child.children.length) bandKeep.push(child);
        else child.destroy?.();
      }
    }
    layer.removeChildren().forEach((child) => child.destroy({ children: true }));
  }
  const here = houseFloorHere();
  const views = new Map();
  const ordered = renderOrder(decor);
  const slots = setBandSlots(layers, ordered);
  ordered.forEach((item, i) => {
    // A Door between floors (or building one) is drawn by its own target (spawnDoorTargets).
    if (here != null && item.classTsid === DOOR_CLASS && doorRole(floors, here, item.id)) return;
    const view = furnitureView(PIXI, item);
    view.zIndex = i;
    // BUILDER: the piece being carried stays faint where it was (HandOfDecorator lis_to_hide).
    if (placing?.moveId === item.id) view.alpha = 0.3;
    views.set(item.id, view);
    furnitureHolder(layers, item).addChild(view);
  });
  for (const slot of bandKeep) {
    const band = slot._floorBand;
    const host = band === 'front' ? layers.front : layers.back;
    if (!host) {
      slot.destroy?.({ children: true });
      continue;
    }
    slot.x = -(Number(host.x) || 0);
    slot.zIndex = slots[band] ?? slot.zIndex;
    host.addChild(slot);
  }
  scene.furnitureViews = views;
  scene.dynamicDepthItems = ordered.filter((item) => views.has(item.id) && hasDynamicFurnitureDepth(item));
  // homelights: a lit Glitchmas Tree's lights draw in its view (glitchmas-keepsake-feature), so they go on the new one now.
  engine.query?.('homeFurnitureDrawn', engine);
  refreshDoorTargets(engine);
  scene.hoverGlow = null;
  if (hoverId != null) drawHover(engine);
  scene.furnSel = null;
  if (selected?.kind === 'furniture' && placing?.moveId !== selected.id) {
    const item = placedItem(decor, selected.id);
    if (item) {
      // snaprims: kept, so a picture can leave it out (snapHighlights).
      scene.furnSel = selectionOutline(PIXI, furnitureBounds(item));
      furnitureHolder(layers, item).addChild(scene.furnSel);
    } else selected = null;
  }
  // Nudgery III: every picked piece has its outline (kept with the selection's, for snapHighlights).
  scene.furnPicked = [];
  for (const id of pickedNow()) {
    const item = id === selected?.id ? null : placedItem(decor, id);
    if (!item) continue;
    const g = selectionOutline(PIXI, furnitureBounds(item));
    g.alpha = 0.75;
    furnitureHolder(layers, item).addChild(g);
    scene.furnPicked.push(g);
  }
  drawSwitchWires(engine, layers);
  engine.setData('homeFurnitureFront', layers.front ? layers.front.children.filter((c) => c?.label !== 'home-stack-band').length : 0);
  scene.background?.redraw?.();
  // #772: the lines players stand on follow the pieces as they stand now; #1346: furniture barriers too.
  const bogStyle = inBogApartment() ? (scene?.bogStyle || activeBogStyleNow()) : (inApartment() ? false : null);
  refreshFurnitureLines(scene.background?.platformsScreen, decor, roomX0(), roomY0(), bogStyle);
  refreshFurnitureBarriers(scene.background?.barriers, decor, roomX0(), scene.background?.apartment && !bogStyle ? APARTMENT.floorY : GROUND_Y, roomY0(), bogStyle);
  syncDynamicFurnitureDepth(engine);
  // What was set on a piece rests on it as it stands now (moved, restyled, picked up or sold).
  settleRoomStacks(engine);
  syncHungOnPiece(engine);
  drawStackSelection(engine);
  syncLampTargets(engine);
  publish(engine);
}

/**
 * #1588: a placed Icon or Garden Gnome set on a piece draws in that piece's own holder, in the slot
 * game.js onPieceSlot keeps there for the stacks on it (#1546), as Glitch put every item on furniture
 * just above it in that piece's layer (LocationRenderer.as 1477-1497, MiddleGroundRenderer
 * addItemJustAboveOtherItem 303-305). In the slot they sort with the stacks by when each was set
 * there (a stack's droppedAt, the caller's `at`), the later one in front. Sprite -> { on, at }.
 */
const hungOnPiece = new Map();
/** What is set on a piece draws as a normal-band stack set there does (game.js itemZ(class, 12)). */
const ON_PIECE_Z = BAND_Z.normal + 12;

/** When `c` (a stack sprite, or one hung here) was set on its piece; 0 unknown. */
const setOnPieceAt = (c) => Number(hungOnPiece.get(c)?.at ?? c?.stackPose?.droppedAt) || 0;

/** Piece `view`'s on-piece slot in its holder, made as game.js onPieceSlot makes it (the two share it). */
function pieceSlot(engine, view) {
  const furn = view.parent;
  let slot = furn.children.find((c) => c?.label === 'home-stack-band' && !c.destroyed && c._onPiece === view.furnitureId);
  if (!slot) {
    slot = new engine.PIXI.Container();
    slot.label = 'home-stack-band';
    slot._onPiece = view.furnitureId;
    slot.sortableChildren = true;
    slot.cullPieces = true;
    furn.addChild(slot);
  }
  slot._floorBand = furn.label === 'home-furniture-front' ? 'front' : 'chair';
  slot._hostView = view;
  slot.x = -(Number(furn.x) || 0);
  slot.y = -(Number(furn.y) || 0);
  const z = (Number(view.zIndex) || 0) + 0.5;
  if (slot.zIndex !== z) slot.zIndex = z;
  return slot;
}

function dropEmptySlot(slot) {
  if (slot?.label !== 'home-stack-band' || slot._onPiece == null || slot.destroyed || slot.children.length) return;
  slot.parent?.removeChild(slot);
  slot.destroy?.();
}

/** Whether `c` (a stack, or one hung here) was set on the piece before `spr` (a stack first on a tie). */
function setBefore(c, spr) {
  const t = setOnPieceAt(c);
  const at = setOnPieceAt(spr);
  return t < at || (t === at && (hungOnPiece.get(c)?.seq || 0) < hungOnPiece.get(spr).seq);
}

/** Hang `spr` in `slot` just after the last stack or hung thing set there before it (its rims just under it). */
function hangInSlot(slot, spr) {
  const was = spr.parent;
  const rims = was === slot ? slot.children.filter((c) => c._outlineSource === spr) : [];
  const rest = slot.children.filter((c) => c !== spr && !rims.includes(c));
  let p = 0;
  rest.forEach((c, i) => {
    if ((c.stackPose || hungOnPiece.has(c)) && setBefore(c, spr)) p = i + 1;
  });
  if (was !== slot) {
    slot.addChildAt(spr, p);
    if (was) dropEmptySlot(was);
    return;
  }
  const want = [...rest.slice(0, p), ...rims, spr, ...rest.slice(p)];
  want.forEach((c, i) => {
    if (slot.children[i] !== c) slot.setChildIndex(c, i);
  });
}

let hungSeq = 0;
/**
 * #1588: hang (or take down, `on` null) sprite `spr` on piece `on` of the room on show; `at` when it
 * was set there. Kept, so it follows its piece through redraws, a move between holders and the
 * stacks set there after it. Off a piece it goes back to the entity layer at its own z. True when hung now.
 */
function hangOnPiece(engine, spr, on, at = 0) {
  if (!spr || spr.destroyed) return false;
  const had = hungOnPiece.get(spr);
  if (on == null) {
    if (!had) return false;
    hungOnPiece.delete(spr);
    const was = spr.parent;
    spr.zIndex = had.z;
    if (was?.label === 'home-stack-band' && engine?.entityLayer) {
      engine.entityLayer.addChild(spr);
      dropEmptySlot(was);
    }
    return false;
  }
  hungOnPiece.set(spr, { on, at: Number(at) || 0, z: had ? had.z : spr.zIndex, seq: had ? had.seq : (hungSeq += 1) });
  return hangNow(engine, spr);
}

function hangNow(engine, spr) {
  const row = hungOnPiece.get(spr);
  const view = scene?.furnitureViews?.get(row.on);
  if (!view || view.destroyed || !view.parent) return false;
  spr.zIndex = ON_PIECE_Z;
  hangInSlot(pieceSlot(engine, view), spr);
  return true;
}

/**
 * #1588: the scene is cleared (game.js clearWorldEntities takes everything off the entity layer and
 * the features draw theirs again): what was hung leaves its slot, which may be kept into the next room.
 */
function dropHungOnPiece() {
  for (const spr of hungOnPiece.keys()) {
    const was = spr.parent;
    if (!spr.destroyed && was?.label === 'home-stack-band') {
      was.removeChild(spr);
      dropEmptySlot(was);
    }
  }
  hungOnPiece.clear();
}

/** #1588, each frame and after a furniture redraw: what is hung stays over its piece, in order. */
function syncHungOnPiece(engine) {
  if (!hungOnPiece.size) return;
  for (const spr of [...hungOnPiece.keys()]) {
    if (spr.destroyed) hungOnPiece.delete(spr);
    else hangNow(engine, spr);
  }
}

/** #1356 (I500): interactive targets for all placed lamps (floor, table, wall, ceiling, lanterns) outside Decorate mode. */
let lampTargets = new Map();
function clearLampTargets(engine) {
  for (const entry of lampTargets.values()) {
    if (entry.target) engine?.unregister?.(entry.target);
    else if (entry.box && !entry.box.destroyed) entry.box.destroy({ children: true });
  }
  lampTargets = new Map();
}

function syncLampTargets(engine) {
  clearLampTargets(engine);
  if (!engine?.PIXI || !engine.entityLayer || !scene || scene.room !== 'interior' || scene.construction || mode) return;
  if (!mayTendLights(engine.homeContext?.())) return;
  const { PIXI } = engine;
  const x0 = roomX0();
  const y0 = roomY0();
  for (const item of decor?.placed || []) {
    // #1539: a Light Switch is flipped from here too (home_light_switch).
    const isSwitch = isLightSwitch(item);
    if (!isSwitch && (!isLampFurniture(item) || isStorageClass(item.classTsid) || isTrophyCaseClass(item.classTsid))) continue;
    const { w, h } = furnitureSize(item.classTsid, item.upgradeId, item);
    const box = new PIXI.Container();
    box.x = Math.round(x0 + item.x);
    box.y = Math.round(y0 + item.y);
    box.zIndex = 12;
    const top = item.slot === 'ceiling' ? 0 : -h;
    const g = new PIXI.Graphics();
    g.rect(-w / 2, top, w, h).fill({ color: 0xffffff, alpha: 0.001 });
    box.addChild(g);
    box._worldHitW = w;
    box._worldHitH = h;
    if (item.slot === 'ceiling') box._worldHitBelow = h;
    box.rimArt = () => scene?.furnitureViews?.get(item.id)?.art || null;
    engine.entityLayer.addChild(box);
    if (isSwitch) {
      const builtIn = switchBuiltIn(item, decor.placed);
      const on = switchIsOn(item, decor.placed, builtIn);
      const target = engine.register({
        featureId: HOMES_FEATURE_ID,
        classId: 'home_light_switch',
        label: pieceLabel(item, furnitureDef(item.classTsid).label),
        subtitle: switchWorks(item, decor.placed, builtIn) ? (on ? LIGHT_SWITCH_TEXT.subtitleOn : LIGHT_SWITCH_TEXT.subtitleOff) : LIGHT_SWITCH_TEXT.unwired,
        sprite: box,
        reachAnywhere: true,
        state: { uid: item.id, itemClass: item.classTsid },
      });
      lampTargets.set(item.id, { target, box });
      continue;
    }
    const level = pieceLightLevel(item);
    const target = engine.register({
      featureId: HOMES_FEATURE_ID,
      classId: 'home_lamp',
      label: pieceLabel(item, furnitureDef(item.classTsid).label),
      subtitle: level > 0 ? `Lit (${lightStep(level).label})` : 'Off',
      sprite: box,
      reachAnywhere: true,
      state: { uid: item.id, itemClass: item.classTsid },
    });
    lampTargets.set(item.id, { target, box });
  }
}

function furnitureBounds(item) {
  const { w, h } = furnitureSize(item.classTsid, upgradePreview?.id === item.id ? upgradePreview.upgradeId : item.upgradeId, item);
  const top = item.slot === 'ceiling' ? item.y : item.y - h;
  return { x: item.x - w / 2, y: top, w, h };
}

function selectionOutline(PIXI, b) {
  const g = new PIXI.Graphics();
  g.roundRect(b.x - 5, b.y - 5, b.w + 10, b.h + 10, 8).stroke({ width: 2, color: 0xffd76a, alpha: 1 });
  g.roundRect(b.x - 5, b.y - 5, b.w + 10, b.h + 10, 8).fill({ color: 0xffd76a, alpha: 0.08 });
  g.zIndex = 9999;
  return g;
}

// ---------------------------------------------------------------------------
// Cultivation views and delegated spawns
// ---------------------------------------------------------------------------

/**
 * Pods, mounds and hives: each OGA frame's size and, in it, the item's x,y (#512, R12): Glitch stood
 * the whole SWF stage's bottom centre there (LocationItemstackView.as 853-854), which the frame,
 * cut to what is drawn, no longer shows (build-homes.mjs from the SWF, tools/swf-stage.mjs).
 */
const POD_ART = Object.fromEntries(Object.values(CULTIVATION_CLASSES)
  .filter((d) => d.art && d.artSize && d.artFoot)
  .map((d) => [d.art, { w: d.artSize[0], h: d.artSize[1], foot: d.artFoot }]));

/** A pod's art on its item's x,y (the walk line), as the client drew it. */
function standPodArt(spr, art) {
  spr.anchor.set(art.foot[0] / art.w, art.foot[1] / art.h);
}

function cultivationWorldX(item, state = activeCult()) {
  return homeStreetLayout(state).houseX + item.rx;
}

/**
 * createItemStackWithPoof (locations/location.js 2054-2070) for a yard
 * cultivation: quests/quest.js 1880 (a finished restore poofs its new end
 * item in where the proto stood) and items/include/cultivation.js 75
 * replaceWithDepleted -> item.js 478-488 replaceWithPoofIfOnGround (a worn
 * out item poofs into its proto). proto_puff and PROTO_PUFF, centred on the
 * new stack (js/overlay-art.js playPoofIn). Queued here and played once the
 * yard is redrawn (spawnCultivations), dropped if no redraw comes within 2 s.
 */
const pendingPoofs = [];
const POOF_ITEM_H = { rock: 60, garden: 50, patch: 40, node: 90, hive: 107 };

function queueCultivationPoof(item, st, { proto = false } = {}) {
  const def = cultivationDef(item?.protoClass);
  if (!def || def.kind === 'tower') return;
  const art = proto ? PROTO_DEPLETED_ART[item.protoClass] : null;
  const itemH = art ? art[4] : (def.art && POD_ART[def.art]?.h) || POOF_ITEM_H[def.kind] || 60;
  pendingPoofs.push({ id: item.id, st, itemH, at: Date.now() });
}

function playPendingPoofs(engine, st, before = null) {
  const now = Date.now();
  for (let i = pendingPoofs.length - 1; i >= 0; i -= 1) {
    const row = pendingPoofs[i];
    if (now - row.at > 2000) { pendingPoofs.splice(i, 1); continue; }
    if (row.st !== st) continue;
    pendingPoofs.splice(i, 1);
    const item = st.items.find((r) => r.id === row.id);
    if (!item) continue;
    engine.playSound?.('PROTO_PUFF', { volume: 0.5 });
    playPoofIn(engine.PIXI, { layer: engine.fxLayer || engine.entityLayer, x: cultivationWorldX(item, st), bottom: itemGroundY(st, item) + 6, itemH: row.itemH });
    // poofItIn's fade (LocationItemstackView.as 739, 768): whatever the redraw drew for this item (G298).
    const faded = before ? fadeInNewNear(engine.entityLayer, before, { x: cultivationWorldX(item, st), halfW: footprint(item.protoClass) }) : [];
    if (engine.setData) engine.setData('homePoofFade', String(faded.length));
  }
  if (engine.setData) engine.setData('homePoof', String(now));
}

/** A pod's, mound's or hive's recovered art on its spot (POD_ART), on the owner's yard and a visitor's. */
function drawPodArt(engine, def, x, groundY) {
  const art = POD_ART[def.art];
  if (!art) return null;
  const spr = new engine.PIXI.Sprite(textureFromUrl(`assets/sprites/cultivation/${def.art}.webp`));
  standPodArt(spr, art);
  spr.x = x;
  spr.y = groundY;
  spr.zIndex = 14;
  spr.width = art.w;
  spr.height = art.h;
  engine.entityLayer.addChild(spr);
  return spr;
}

/** A worn-out cultivation's proto art (PROTO_DEPLETED_ART) in its box, on the owner's yard and a visitor's. */
function drawProtoBox(engine, item, x, groundY, depth = null) {
  const { PIXI } = engine;
  const art = PROTO_DEPLETED_ART[item.protoClass];
  const box = new PIXI.Container();
  box.x = x;
  box.y = groundY + 6;
  box.zIndex = depthZ(14, depth);
  if (art) {
    const [file, ox, oy, w, h] = art;
    const spr = new PIXI.Sprite(textureFromUrl(`assets/sprites/cultivation/proto/${file}`));
    spr.anchor.set(ox / w, oy / h);
    spr.width = w;
    spr.height = h;
    box.addChild(spr);
  }
  engine.entityLayer.addChild(box);
  return box;
}

function shimEngine(engine, population, points) {
  return Object.create(engine, {
    population: { value: population },
    placement: { value: (key) => points[key] || [] },
  });
}

/**
 * The yard's cultivations (the home street's, or the back yard's in the
 * house), each kind through its own system, with this yard's world slots.
 */
function spawnCultivations(engine, st = activeCult()) {
  const now = Date.now();
  const tsid = yardTsid(st);
  const groundY = yardGroundY(st);
  const world = engine.streetWorld ? engine.streetWorld(tsid) : null;
  // A queued poof fades in what this redraw adds for its item (playPendingPoofs, G298).
  const poofBefore = pendingPoofs.length ? new Set(engine.entityLayer?.children || []) : null;
  // R5: the parts a visitor's yard draws too (yardDrawParts, drawVisitorYard).
  const parts = yardDrawParts(st.items, now);
  const each = (kind) => parts.filter((p) => p.part === kind);
  // Rocks: the yard's own rock slots, in cultivation order.
  const rocks = each('rock').map((p) => p.item);
  rocks.forEach((item, index) => {
    const target = engine.spawnMineRock?.(rockClassFor(item.endClass), cultivationWorldX(item, st), groundY, index);
    // #1450: tag the spawned rock target with its exact cultivation id so depletion wear never hits an adjacent rock.
    if (target?.state) target.state.cultivationId = item.id;
  });
  if (Array.isArray(world?.rocks)) world.rocks.length = rocks.length;
  // Gardens: their plots live with the cultivation.
  for (const { item, def } of each('garden')) {
    if (!engine.spawnGarden) break;
    const target = engine.spawnGarden({
      x: cultivationWorldX(item, st),
      y: itemGroundY(st, item) + 2,
      depth: itemDepth(st, item),
      gardenType: def.gardenType,
      cols: def.cols,
      rows: def.rows,
      label: def.label.replace(/^S\. |^M\. |^L\. /, ''),
      garden: st.gardens[item.id] || null,
      detached: true,
      // The balcony's gardens sit in Tiny Speck's apartment bed (garden_new.js style apartment_2).
      ...(isBalcony(st) ? { style: BALCONY_BED.gardenStyle } : {}),
      // Lane treeyard: the treehouse yard's garden is the render's, 4 x 3 bare plots (style none).
      ...(treeYardGarden(st, item) ? (({ cols, rows, style }) => ({ cols, rows, style }))(treeYardGarden(st, item)) : {}),
      // Froughtful Villa root cellar: starter garden sits bare in underground earth (style none).
      ...(bogCellarGarden(st, item) ? (({ cols, rows, style }) => ({ cols, rows, style }))(bogCellarGarden(st, item)) : {}),
    });
    if (target?.state?.garden) st.gardens[item.id] = target.state.garden;
    // The profile's diorama names the garden by its kind (js/home-layout.js).
    if (target?.sprite) {
      target.sprite.homeLayout = { k: 'cultivation', i: item.protoClass };
      // The bed and its plots are drawn beside the target's own (invisible) foot: they are the garden's art.
      const bed = target._gardenRoot;
      if (bed) bed.homeLayoutPartOf = target.sprite;
      for (const cell of Object.values(bed?.plotViews || {})) cell.homeLayoutPartOf = target.sprite;
    }
  }
  // Pods, mounds and hives: their recovered art, then the resource nodes.
  for (const { item, def } of each('art')) drawPodArt(engine, def, cultivationWorldX(item, st), groundY);
  const population = { resourceNodeClasses: [] };
  const points = {};
  for (const { item, node } of each('node')) {
    const cls = node.classTsid.startsWith('peat_') ? 'peat_1' : node.classTsid;
    population.resourceNodeClasses.push(node.classTsid);
    (points[`resource:${cls}`] ||= []).push({ x: cultivationWorldX(item, st) + node.dx, y: groundY + node.dy });
  }
  if (population.resourceNodeClasses.length) {
    resourceNodesFeature.onStreetEnter({ tsid }, shimEngine(engine, population, points));
  }
  // Patches: the patches feature runs dig / tend / plant / seedling / tree.
  // Only live Patches: a worn-out one is drawn as its proto (spawnProtos), not as a plot (#501).
  const { soilCounts, soilPoints } = yardSoilInput(st.items, (item) => ({ x: cultivationWorldX(item, st), y: itemGroundY(st, item), depth: itemDepth(st, item) }));
  if (Object.keys(soilCounts).length) {
    patchesFeature.onStreetEnter({ tsid, soilCounts }, shimEngine(engine, engine.population, soilPoints));
  }
  // Worn-out cultivations: their protos and Restore projects.
  spawnProtos(engine, st);
  if (pendingPoofs.length) playPendingPoofs(engine, st, poofBefore);
  if (mode === 'cultivate') drawCultivationMarkers(engine);
  // The back yard, the balcony, the treehouse yard, and the bog root cellar have no Tower (cultivation_get_available: street only) and no street rock.
  if (isBackYard(st) || isBalcony(st) || isTreeYard(st) || isBogCellar(st)) return;
  // The street's Magic Rock (G231), then the Tower (proto or built); the
  // Tower's quest talk goes through that rock (towerBridge.rock).
  syncStreetRock(engine);
  const tower = towerItem(cult);
  towerApi.spawnStreet(engine, {
    item: tower,
    x: tower ? cultivationWorldX(tower) : null,
    groundY: STREET_GROUND_Y,
  });
}

function drawCultivationMarkers(engine) {
  const { PIXI } = engine;
  if (!scene) return;
  scene.markers?.destroy({ children: true });
  scene.markers = null;
  if (!inYard()) return;
  const st = activeCult();
  const Y = yardGroundY(st);
  const g = new PIXI.Container();
  g.zIndex = 45;
  for (const item of st.items) {
    const x = cultivationWorldX(item, st);
    const Y = itemGroundY(st, item);
    // The balcony: each pad its spot in the bed (BALCONY_BED).
    const half = isBalcony(st) ? BALCONY_BED.spots[0].half : footprint(item.protoClass);
    const sel = selected?.kind === 'cultivation' && selected.id === item.id;
    const pad = new PIXI.Graphics();
    pad.roundRect(x - half, Y - 4, half * 2, 14, 7).fill({ color: sel ? 0xffd76a : 0xffffff, alpha: sel ? 0.28 : 0.14 });
    pad.roundRect(x - half, Y - 4, half * 2, 14, 7).stroke({ width: 2, color: sel ? 0xffd76a : 0xffffff, alpha: sel ? 0.95 : 0.4 });
    if (cultivationDef(item.protoClass)?.kind === 'tower') {
      g.addChild(pad);
      continue;
    }
    if (item.depleted) {
      // A proto: its Restore project's progress instead of a lifespan.
      const perc = projectApi.percent(restoreJobId(item, st));
      pad.roundRect(x - 30, Y + 16, 60, 6, 3).fill({ color: 0x2b2a33, alpha: 0.55 });
      if (perc > 0) pad.roundRect(x - 30, Y + 16, 60 * perc, 6, 3).fill(0xe8b23d);
      g.addChild(pad);
      continue;
    }
    // Lifespan bar (buildConfig lifespan.percentage_left)
    const left = lifespanLeft(item, qaWear(engine));
    pad.roundRect(x - 30, Y + 16, 60, 6, 3).fill({ color: 0x2b2a33, alpha: 0.55 });
    pad.roundRect(x - 30, Y + 16, 60 * left, 6, 3).fill(left > 0.3 ? 0x7cc35a : 0xe0a84a);
    g.addChild(pad);
  }
  // HOMEMAIL / PORCH: the Mail Dispatcher, the Mailbox and the Magic Rock can be picked up here too.
  for (const id of scene.room === 'street' ? MOVABLE_FIXTURE_IDS : []) {
    const spr = fixtureTarget(engine, id)?.sprite;
    if (!spr) continue;
    const half = MOVABLE_FIXTURES[id].half;
    const sel = selected?.kind === 'fixture' && selected.id === id;
    const pad = new PIXI.Graphics();
    pad.roundRect(spr.x - half, Y - 4, half * 2, 14, 7).fill({ color: sel ? 0xffd76a : 0xffffff, alpha: sel ? 0.28 : 0.14 });
    pad.roundRect(spr.x - half, Y - 4, half * 2, 14, 7).stroke({ width: 2, color: sel ? 0xffd76a : 0xffffff, alpha: sel ? 0.95 : 0.4 });
    g.addChild(pad);
  }
  engine.entityLayer.addChild(g);
  scene.markers = g;
}

function cultivationAt(x) {
  const st = activeCult();
  if (isBalcony(st)) {
    const spot = balconySpotAt(x - homeStreetLayout(st).houseX);
    if (spot) {
      const hit = st.items.find((item) => item.rx === spot.x);
      if (hit) return hit;
    }
  }
  let best = null;
  for (const item of st.items) {
    const d = Math.abs(cultivationWorldX(item, st) - x);
    if (d <= footprint(item.protoClass) && (!best || d < best.d)) best = { item, d };
  }
  return best?.item || null;
}

function nearestCultivation(engine, kinds, filter = null) {
  const px = engine.player?.x ?? 0;
  let best = null;
  const st = activeCult();
  for (const item of liveItems(st.items)) {
    if (!kinds.includes(cultivationDef(item.protoClass)?.kind)) continue;
    if (filter && !filter(item)) continue;
    const d = Math.abs(cultivationWorldX(item, st) - px);
    if (!best || d < best.d) best = { item, d };
  }
  return best && best.d < 360 ? best.item : null;
}

/** Remove a cultivation and keep every other one's saved state on its own item. */
function uncultivate(engine, id) {
  const st = activeCult();
  const gone = st.items.find((row) => row.id === Number(id));
  if (gone?.depleted) {
    // items/proto_*.js remove: a running project needs Wine of the Dead first.
    const jobId = restoreJobId(gone, st);
    if (projectApi.inProgress(jobId)) {
      const msg = 'Pour some Wine of the Dead to cancel the project first.';
      engine.toast(msg, 3200);
      return { ok: false, reason: 'project', msg };
    }
  }
  const result = withRekey(engine, () => removeCultivation(st, id), st);
  if (!result?.ok) return result;
  if (gone?.depleted) projectApi.unregister(restoreJobId(gone, st), { dropRow: true });
  if (selected?.kind === 'cultivation' && selected.id === Number(id)) selected = null;
  engine.pushActivity(isBogCellar(st) ? BOG_APARTMENT_TEXT.cult.removed(result.label) : isBalcony(st) ? BALCONY_CULT_TEXT.removed(result.label) : `You removed the ${result.label} from your yard.`);
  // A worn-out one gives back its materials (proto onRemoved: pc.runDropTable('cult_remove_*')), into the
  // pack as any drop is; online the save write carries them to the ledger like other drops (payDrop).
  const table = removeDropTable(gone);
  if (table) result.drop = payDrop(engine, rollDropTable(table), { source: 'cultivation_remove' });
  engine.save();
  return result;
}

// ---------------------------------------------------------------------------
// Protos: depletion and restoration
// ---------------------------------------------------------------------------

const WOTD = 'wine_of_the_dead';
/** Live proto targets by restore job id (for the project's "Thanks!" bubble). */
const protoTargets = new Map();

function qaWear(engine) {
  return qaWearOpts(engine?.param?.('cultwear'));
}

/** Carry every other cultivation's node / plot / rock state across a change to one item. */
function withRekey(engine, mutate, st = activeCult()) {
  const tsid = yardTsid(st);
  const world = engine.streetWorld ? engine.streetWorld(tsid) : null;
  const slot = engine.streetSlot('resource-nodes', tsid);
  const soil = engine.streetSlot('patches', tsid);
  const now = Date.now();
  const beforeKeys = nodeKeyMap(st.items, now);
  const beforeSoil = soilKeyMap(st.items);
  const beforeRocks = rockItems(st.items).map((row) => row.id);
  const result = mutate();
  if (!result?.ok) return result;
  slot.nodes = rekeyNodes(slot.nodes || {}, beforeKeys, nodeKeyMap(st.items, now));
  soil.plots = rekeyNodes(soil.plots || {}, beforeSoil, soilKeyMap(st.items));
  if (world) world.rocks = rekeyRocks(world.rocks || [], beforeRocks, rockItems(st.items).map((row) => row.id));
  return result;
}

/** The proto's Restore project (items/proto_*.js classProps job_class_id). */
function restoreJob(item) {
  const cat = projectApi.catalog();
  const rest = cat?.restorations?.[item.protoClass];
  if (!rest) return null;
  const first = cat.classes[rest.phases[0].classTsid];
  return {
    kind: 'restore',
    title: first?.title || rest.label,
    label: cultivationDef(item.protoClass).label,
    desc: first?.desc || '',
    phases: rest.phases,
    // Restorations were sized for a home owner: the source amounts.
    divisor: 1,
    rewardMultiplier: restoreRewardMultiplier(item),
  };
}

function protoIcon(protoClass) {
  return `assets/sprites/cultivation/proto/${PROTO_DEPLETED_ART[protoClass]?.[0] || `${protoClass}.webp`}`;
}

function registerRestore(engine, item, st = cult) {
  const jobId = restoreJobId(item, st);
  const job = restoreJob(item);
  if (!job) return false;
  const back = isBackYard(st);
  const balcony = isBalcony(st);
  const tree = isTreeYard(st);
  const bog = isBogCellar(st);
  // HOMES3 (multiplayer): the realtime server's id makes the project one everyone at your home shares.
  // The balcony's, bog root cellar's, and treehouse yard's are yours alone.
  const wire = balcony || tree || bog ? null : engine.query?.('homeRestoreWire', item, back ? 'back' : 'street', engine);
  if (typeof wire === 'string' && wire) job.wire = wire;
  return projectApi.register(jobId, job, {
    kicker: bog ? 'Your root cellar' : balcony ? 'Your balcony' : tree ? TREEHOUSE_TEXT.yardKicker : back ? 'Your yard' : 'Your home street',
    place: bog ? 'in your root cellar' : balcony ? 'on your balcony' : tree ? TREEHOUSE_TEXT.yardPlace : back ? 'in your yard' : 'on your home street',
    iconUrl: protoIcon(item.protoClass),
    note: item.wotd ? 'Wine of the Dead wore this one out, so restoring it will not lengthen its life.' : `Restoring it brings it back with ${Math.round(Math.min(2, lifespanMultiplier(item) + 0.05) * 100)}% of its lifespan.`,
    target: () => protoTargets.get(jobId) || null,
    onDone: (eng, info) => finishRestore(eng, item.id, jobId, st, { byMe: info?.byMe !== false, endClass: info?.end }),
  });
}

/** Register every proto's project, in both yards (the street-jobs catalog loads asynchronously). */
function registerRestores(engine) {
  return projectApi.ready().then(() => {
    for (const st of [cult, backCult, ...(aptCult ? [aptCult] : []), ...(bogCult ? [bogCult] : []), ...(treeCult ? [treeCult] : []), ...otherRoomCults()]) {
      for (const item of st.items) if (item.depleted && !projectApi.registered(restoreJobId(item, st))) registerRestore(engine, item, st);
    }
    if (inYard()) {
      const st = activeCult();
      for (const item of st.items) {
        const target = item.depleted ? protoTargets.get(restoreJobId(item, st)) : null;
        if (target) target.subtitle = protoSubtitle(item, st);
      }
      if (mode === 'cultivate') drawCultivationMarkers(engine);
    }
    publish(engine);
  });
}

function protoSubtitle(item, st = activeCult()) {
  const jobId = restoreJobId(item, st);
  const perc = projectApi.percent(jobId);
  if (projectApi.inProgress(jobId)) return `Restore project ${Math.round(perc * 100)}% done`;
  return 'Worn out · start a project to restore it';
}

function spawnProtos(engine, st = activeCult()) {
  protoTargets.clear();
  for (const { item, def } of yardDrawParts(st.items).filter((p) => p.part === 'proto')) {
    const box = drawProtoBox(engine, item, cultivationWorldX(item, st), itemGroundY(st, item), itemDepth(st, item));
    const target = engine.register({
      classId: item.protoClass,
      featureId: HOMES_FEATURE_ID,
      label: def.label,
      subtitle: protoSubtitle(item, st),
      sprite: box,
      state: { cultivationId: item.id },
    });
    protoTargets.set(restoreJobId(item, st), target);
  }
  if (st.items.some((row) => row.depleted)) registerRestores(engine);
}

/**
 * include/cultivation.js addWear -> onDepleted -> replaceWithDepleted: the
 * worn-out item becomes its proto in the same spot.
 */
function depleteItem(engine, id, { wotd = false } = {}, st = activeCult()) {
  const result = withRekey(engine, () => depleteCultivation(st, id, { wotd }), st);
  if (!result?.ok) return result;
  if (selected?.kind === 'cultivation' && selected.id === Number(id)) selected = null;
  queueCultivationPoof(result.item || st.items.find((r) => r.id === Number(id)), st, { proto: true });
  // A Wine of the Dead pour sends no line: makeDepleted -> replaceWithDepleted (include/cultivation.js 52-82).
  if (!wotd) engine.pushActivity(`Your ${result.label} wore out. Restore it with a project, or cultivate something new.`);
  engine.toast(`Your ${result.label} has worn out. Click it to start a project to restore it.`, 3600);
  engine.save();
  registerRestores(engine);
  return result;
}

/** quest.js doJobEffects type 5: the item comes back, a little longer-lived. */
function finishRestore(engine, id, jobId, st = cult, { byMe = true, endClass = '' } = {}) {
  // #860: times_restored is one counter across the yards (the best item), and counts only
  // when this player finished this restore and the one before (quest.js 1897-1904).
  const timesBest = Math.max(0, ...[cult, backCult, aptCult, bogCult, treeCult, ...otherRoomCults()].map((y) => Number(y?.timesRestored) || 0));
  const result = withRekey(engine, () => restoreCultivation(st, id, { now: Date.now(), byMe, timesBest, endClass }), st);
  if (!result?.ok) return '';
  if (result.timesGain) engine.achievement('cultivation:times_restored', result.timesGain);
  engine.save();
  restoreLast = `${result.item.protoClass.replace('proto_', '')}:${result.after.toFixed(2)}`;
  queueCultivationPoof(result.item, st);
  engine.setData('homeRestore', restoreLast);
  // After the panel shows "Finished", drop the spent project and redraw the yard.
  setTimeout(() => {
    projectApi.unregister(jobId, { dropRow: true });
    if (inYard() && activeCult() === st) engine.refreshHomeScene?.();
  }, 0);
  const pct = Math.round(result.after * 100);
  return result.after > result.before
    ? `Your ${result.label} is back, and it will last ${pct}% as long as the first one did.`
    : `Your ${result.label} is back with ${pct}% of the original lifespan.`;
}
let restoreLast = '';

/**
 * items/wine_of_the_dead.js getValidTargets: every cultivated item on the home
 * street, plus the protos whose project has started, but never the finished
 * Tower. Rows for js/wine-pour.js: { id, kind, name, x, y }.
 * #1076: wherever Cultivate works (inYard: the home street, the back yard, the apartment's
 * balcony garden), so a worn-out balcony bed mid-restore can be poured on too.
 */
function pourTargets(engine) {
  const home = engine.homeContext?.() || {};
  if (!home.inHome || !home.owned || !inYard()) return [];
  const st = activeCult();
  const soil = engine.streetSlot?.('patches', yardTsid(st))?.plots || {};
  const soilKeys = soilKeyMap(st.items);
  const rows = [];
  for (const item of st.items) {
    const def = cultivationDef(item.protoClass);
    if (!def) continue;
    const base = { id: item.id, x: cultivationWorldX(item, st), y: itemGroundY(st, item) };
    if (def.kind === 'tower') {
      // proto_furniture_tower_chassis (name_single "Tower") with its job started.
      if (item.endClass !== TOWER_CHASSIS && towerApi.projectStarted?.()) rows.push({ ...base, kind: 'proto', tower: true, name: 'Tower' });
      continue;
    }
    if (item.depleted) {
      if (projectApi.inProgress(restoreJobId(item, st))) rows.push({ ...base, kind: 'proto', name: def.label });
      continue;
    }
    // A Patch's tree, seedling or dead tree keeps its proto_class (patch.js:751, trants.js:774).
    const plot = def.kind === 'patch' ? soil[soilKeys.get(item.id)?.[0]] : null;
    const name = plot ? plotLabel(plot) : def.kind === 'garden' ? 'Garden' : def.label;
    rows.push({ ...base, kind: 'cultivated', name });
  }
  return rows;
}

/** The pour target where the avatar stands (nearest within 200 px), or null. */
function pourTargetHere(engine) {
  return nearestPourTarget(pourTargets(engine), engine.player);
}

/**
 * Pour on one row after the confirm (items/wine_of_the_dead.js modal_callback). `ds`: the bottle's
 * stack when it was dragged there (#515, js/drag-stack.js): that stack gives the bottle.
 */
function applyPour(engine, row, ds = null) {
  const st = activeCult();
  const item = st.items.find((r) => r.id === Number(row?.id));
  if (!item || countItem(engine.inv, WOTD) < 1) return false;
  if (row.tower) {
    if (item.endClass === TOWER_CHASSIS || !towerApi.cancelProject?.(engine)) return false;
    engine.pushActivity(WOTD_TEXT.canceled('Tower'));
  } else if (item.depleted) {
    const jobId = restoreJobId(item, st);
    if (!projectApi.inProgress(jobId)) return false;
    projectApi.cancel(engine, jobId);
    engine.pushActivity(WOTD_TEXT.canceled(cultivationDef(item.protoClass).label));
  } else {
    if (cultivationDef(item.protoClass)?.kind === 'tower') return false;
    // apiSetTimerX('makeDepleted', 3000, true): it wears out as the pour finishes.
    const id = item.id;
    const cycle = item.cycle || 0;
    pourLast = `pouring:${id}`;
    engine.setData('homePour', pourLast);
    setTimeout(() => {
      const now = st.items.find((r) => r.id === id);
      if (!now || now.depleted || (now.cycle || 0) !== cycle) return;
      depleteItem(engine, id, { wotd: true }, st);
      pourLast = `depleted:${id}`;
      engine.setData('homePour', pourLast);
      engine.refreshHomeScene?.();
    }, WOTD_DEPLETE_MS);
  }
  pourFx(engine, row);
  if (ds) takeDragged(engine, ds, 1);
  removeItem(engine.inv, WOTD, 1);
  engine.achievement('wotd:poured_on_something', 1);
  if (row.tower || item.depleted) {
    pourLast = `canceled:${item.id}`;
    engine.setData('homePour', pourLast);
  }
  engine.updateHud();
  engine.save();
  publish(engine);
  engine.refreshHomeScene?.();
  return true;
}
let pourLast = '';
let wotdDemoDone = false;
let wotdPlaced = false;
let wotdTreeDone = false;
let pourSheets = null;
let pourOverlay = null; // { clip, startedAt, lifeMs, end }
let pourDrag = null; // { over, ds } (ds: the dragged stack, js/drag-stack.js)
let pourTip = null;

/** The live target drawn for a pour row: the one standing nearest its x. */
function pourRowTarget(engine, row) {
  let best = null;
  let bestD = 48;
  for (const t of engine.interactables || []) {
    const s = t?.sprite;
    if (!s || s.destroyed || s === engine.player || !Number.isFinite(s.x)) continue;
    const d = Math.abs(s.x - row.x);
    if (d < bestD) {
      best = t;
      bestD = d;
    }
  }
  return best;
}

function pourRowSprite(engine, row) {
  return pourRowTarget(engine, row)?.sprite || null;
}

/**
 * The top of the target's art (LocationItemstackView getYAboveDisplay): a tree's
 * measured artHeight (js/speech-placement.js giveArtHeight) above its feet, else
 * the top of its sprite.
 */
function pourRowTop(target, row) {
  const spr = target?.sprite;
  if (!spr) return Number(row.y) - 60;
  const art = Number(target.artHeight) || 0;
  return art > 0 ? spr.y - art : displayTopOf(spr);
}

/**
 * wine_of_the_dead.js modal_callback 218-262: walk to 100 px short of the
 * target, facing it, and play the bottle's tool_animation on it for 3 s
 * (itemstack_overlay at its top + 20, 10 px toward you, flipped when it is on
 * your left). The overlay goes at the next street change like every other.
 */
function pourFx(engine, row) {
  const p = engine.player;
  if (!p || !row) return;
  const target = pourRowTarget(engine, row);
  const spr = target?.sprite || null;
  const tx = spr ? spr.x : row.x;
  const ap = pourApproach(tx, p.x);
  engine.moveAvatar?.(ap.endpoint, ap.face);
  const top = pourRowTop(target, row);
  const at = itemstackOverlayPoint(tx, top, { dx: ap.deltaX, dy: WOTD_TOOL.deltaY });
  const { PIXI } = engine;
  pourSheets ||= createSheetLoader(PIXI);
  pourOverlay?.end();
  const sheet = WOTD_TOOL.sheet;
  const tsid = engine.streetTsid;
  // G923 (wine_of_the_dead.js 249-261): everyone else sees the bottle over you, mirrored as the pour is.
  engine.query?.('itemBubbleStarted', 'wine_of_the_dead', WOTD_TOOL.durationMs, engine, { flipped: ap.flipped });
  pourSheets.load(sheet).then(() => {
    const frames = pourSheets.frames(sheet);
    // An itemstack_overlay goes in the overlay holder, over the street's front layers (AnnouncementController.as 503-540).
    const layer = engine.fxLayer || engine.entityLayer;
    if (!frames.length || engine.streetTsid !== tsid || !layer) return;
    const clip = new PIXI.AnimatedSprite(frames);
    anchorBottomCentre(clip, 'held');
    clip.x = at.x;
    clip.y = at.y;
    clip.scale.x = ap.flipped ? -1 : 1;
    clip.loop = false;
    clip.animationSpeed = pixiSpeed(sheet.fps);
    clip.zIndex = 60;
    clip.eventMode = 'none';
    clip.alpha = 0;
    layer.addChild(clip);
    clip.play();
    let release = null;
    const end = () => {
      release?.();
      release = null;
      if (!clip.destroyed) clip.destroy();
      if (pourOverlay?.clip === clip) pourOverlay = null;
      engine.setData('homePourFx', 'done');
    };
    release = trackOverlay(end);
    pourOverlay = { clip, startedAt: Date.now(), lifeMs: overlayLifeMs(WOTD_TOOL.durationMs), end };
    engine.setData('homePourFx', `${ap.state}:${Math.round(at.x)},${Math.round(at.y)}`);
  });
}

function tickPourOverlay(now = Date.now()) {
  const o = pourOverlay;
  if (!o) return;
  if (o.clip.destroyed) {
    o.end();
    return;
  }
  const ms = now - o.startedAt;
  if (ms >= o.lifeMs) o.end();
  else o.clip.alpha = overlayAlpha(ms, WOTD_TOOL.durationMs);
}

function gameCanvas() {
  return typeof document === 'undefined' ? null : document.querySelector('canvas[aria-label="Groddle game world"]');
}

/** The pour row under a client point (its drawn sprite's bounds), or null. */
function pourRowAt(engine, clientX, clientY) {
  const canvas = gameCanvas();
  if (!canvas) return null;
  const rect = canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return null;
  const res = Number(canvas.dataset.renderResolution) || 1;
  const sx = ((clientX - rect.left) * (canvas.width / res)) / rect.width;
  const sy = ((clientY - rect.top) * (canvas.height / res)) / rect.height;
  let best = null;
  let bestD = Infinity;
  for (const row of pourTargets(engine)) {
    const spr = pourRowSprite(engine, row);
    const b = spr?.getBounds?.();
    if (!b || !b.width) continue;
    if (sx < b.x - 8 || sx > b.x + b.width + 8 || sy < b.y - 8 || sy > b.y + b.height + 8) continue;
    const d = Math.abs(sx - (b.x + b.width / 2));
    if (d < bestD) {
      best = row;
      bestD = d;
    }
  }
  return best;
}

function showPourTip(text, x, y) {
  if (typeof document === 'undefined') return;
  if (!pourTip) {
    pourTip = document.createElement('div');
    pourTip.className = 'wotd-drag-tip';
    pourTip.dataset.wotdDragTip = '';
    Object.assign(pourTip.style, {
      position: 'fixed', zIndex: '76', pointerEvents: 'none', transform: 'translate(14px, 10px)', padding: '0.2rem 0.55rem',
      borderRadius: '6px', background: '#fffdf6', color: '#302b34', font: '600 13px/1.3 system-ui, sans-serif', boxShadow: '0 2px 6px rgba(0,0,0,0.25)',
    });
    document.body.appendChild(pourTip);
  }
  pourTip.hidden = !text;
  pourTip.style.display = text ? '' : 'none';
  if (!text) return;
  pourTip.textContent = text;
  pourTip.style.left = `${x}px`;
  pourTip.style.top = `${y}px`;
}

function endPourDrag(engine) {
  pourDrag = null;
  showPourTip('');
  engine.setData('homePourDrag', 'none');
}

/** Drop the bottle on a row: the remove verb hands it to verbs.pour with that target (patch.js:66-73), the bottle dragged (#515). */
function dropPour(engine, row, ds = null) {
  if (!row || countItem(engine.inv, WOTD) < 1) return false;
  return confirmPour(engine, row, ds);
}

/**
 * R9 (G967): the bottle dragged onto a cultivated item or a running proto is a target of the drop
 * registry (js/drop-targets.js), so the touch lift pours as a mouse drag does.
 */
const pourTarget = (engine) => ({
  id: 'home-pour',
  order: 40,
  scope: gameCanvas,
  start(d) {
    const st = d.stack;
    pourDrag = st.from === 'pack' && !st.tool && !st.bag && st.cls === WOTD && mode !== 'decorate'
      && countItem(engine.inv, WOTD) > 0 && pourTargets(engine).length ? { over: null, ds: draggedStack(engine, st) } : null;
    if (pourDrag) engine.setData('homePourDrag', 'dragging');
  },
  over(d, at) {
    if (!pourDrag) return null;
    const row = pourRowAt(engine, at.x, at.y);
    pourDrag.over = row;
    engine.setData('homePourDrag', row ? `over:${row.id}` : 'dragging');
    if (!row) {
      showPourTip('');
      return null;
    }
    showPourTip(pourDropTip(ITEM_CATALOG[WOTD]?.label || 'Wine of the Dead', row.name), at.x, at.y);
    return { ok: true };
  },
  leave() {
    if (pourDrag) showPourTip('');
  },
  drop(d, at) {
    const row = pourRowAt(engine, at.x, at.y) || pourDrag?.over;
    const ds = pourDrag?.ds || null;
    endPourDrag(engine);
    if (row) dropPour(engine, row, ds);
  },
  end() {
    if (pourDrag) endPourDrag(engine);
  },
});

/**
 * G267: the home's yes / no questions are confirms, not quest offers: two
 * buttons, no Magic Rock card, no New Quest heading and no quest sound. The
 * source asks each with two choices: wine_of_the_dead.js 187-199 prompts_add
 * (ok / cancel), CultManager.as 119-126 warning_cdVO, HouseStylesDialog.as
 * 113-118 and HouseExpandDialog.as 202-209 cdVO (escape_value false: Escape is
 * the no). engine.scriptedDialogue draws the plain prompt card (familiar.js
 * familiarLook), as game.js confirmEmblemSpend does.
 */
function confirmDialog(engine, { title, kicker, beats, yes, no, onYes }) {
  engine.scriptedDialogue({
    title,
    kicker,
    beats,
    cancelable: true,
    primaryLabel: yes,
    cancelLabel: no,
    onComplete: onYes,
  });
}

/** verbs.pour handler: "Please Confirm!", then the pour (every pour route asks first; `ds`: a dragged bottle's stack). */
function confirmPour(engine, row, ds = null) {
  if (!row) return false;
  confirmDialog(engine, {
    title: WOTD_TEXT.confirmTitle,
    kicker: 'Wine of the Dead',
    beats: [{ text: pourConfirmText(row), response: WOTD_TEXT.yes }],
    yes: WOTD_TEXT.yes,
    no: WOTD_TEXT.nevermind,
    onYes: () => applyPour(engine, row, ds),
  });
  pourLast = `confirm:${row.id}`;
  engine.setData('homePour', pourLast);
  return true;
}

/** The sidebar button and the proto verb: pour on that cultivation, wherever you stand. */
function pourWine(engine, id) {
  const row = pourTargets(engine).find((r) => r.id === Number(id));
  if (!row || countItem(engine.inv, WOTD) < 1) return false;
  return confirmPour(engine, row);
}

/**
 * A worn-out item's own menu (#905): Remove, Restore, Pour Wine of the Dead. Every proto_*.js lists
 * verbs.remove first (sort_on 50, before restore 52; proto_herb_garden_large.js 32-80): the owner's
 * only (pols_is_owner; protos are spawned only in your own yard), refused while a project runs, else
 * the same Please Confirm! as Cultivate's Remove.
 */
function protoVerbs(item, engine) {
  const jobId = restoreJobId(item, activeCult());
  const running = projectApi.inProgress(jobId);
  const wine = countItem(engine.inv, WOTD) > 0;
  const ready = projectApi.registered(jobId);
  const chassis = item.endClass === TOWER_CHASSIS;
  return [
    {
      id: 'remove',
      label: 'remove',
      enabled: !running && !chassis,
      tooltip: chassis ? 'A finished Tower stays.' : running ? 'Pour some Wine of the Dead to cancel the project first.' : 'Remove from the location',
      durationMs: 0,
    },
    { id: 'restore', label: 'restore', enabled: ready, tooltip: ready ? 'Start a project to restore this item' : 'Loading the project…', durationMs: 0 },
    {
      id: 'pour_wotd',
      label: 'pour Wine of the Dead',
      enabled: running && wine,
      tooltip: !running ? 'Nothing to cancel yet.' : wine ? 'Cancel the project (everything put in is lost)' : 'You need a Wine of the Dead.',
      durationMs: 0,
    },
  ];
}

// ---------------------------------------------------------------------------
// UI
// ---------------------------------------------------------------------------

const CSS = `
/* Report #279: under the Social drawer (z-hud + 14), as the street's other buttons sit; over the HUD. */
.homes-modes{position:absolute;left:50%;top:92px;transform:translateX(-50%);z-index:calc(var(--z-hud) + 13);display:flex;gap:var(--sp-3)}
.homes-modes[hidden]{display:none}
.homes-modes button{border:none;border-radius:var(--radius-pill);padding:var(--sp-3) var(--sp-7);font-weight:700;font-size:var(--fs-sm);cursor:pointer;background:color-mix(in srgb, var(--surface-card) 94%, transparent);color:var(--text-brown);box-shadow:var(--shadow-2)}
.homes-modes button.on{background:var(--accent);color:var(--text-inverse)}
.homes-modes button.is-nudged{box-shadow:var(--shadow-2),0 0 0 2px var(--accent)}
.homes-modes button.is-nudge-pulse{animation:homes-nudge-pulse 1.4s ease-out 1}
@keyframes homes-nudge-pulse{0%{transform:scale(1)}30%{transform:scale(1.12)}60%{transform:scale(.97)}100%{transform:scale(1)}}
@media (prefers-reduced-motion: reduce){.homes-modes button.is-nudge-pulse{animation:none}}
/* #808 (Austin 2026-12-11): the row fades while you jump or fall and comes back when you land (syncModesAir). */
.homes-modes{transition:opacity var(--motion-med) var(--ease-out),visibility 0s linear 0s}
.homes-modes.is-airborne{opacity:0;visibility:hidden;pointer-events:none;transition:opacity var(--motion-med) var(--ease-out),visibility 0s linear var(--motion-med)}
@media (prefers-reduced-motion: reduce){.homes-modes,.homes-modes.is-airborne{transition:none}}
.homes-nudge{position:absolute;top:calc(100% + var(--sp-3));left:50%;transform:translateX(-50%);margin:0;padding:var(--sp-2) var(--sp-5);border-radius:var(--radius-pill);background:var(--surface-card);color:var(--text-brown);font-size:var(--fs-sm);font-weight:700;white-space:nowrap;box-shadow:var(--shadow-2);pointer-events:none}
.homes-styles{position:absolute;left:50%;top:56px;transform:translateX(-50%);z-index:calc(var(--z-panel) + 10);width:min(600px,calc(100% - 20px));max-height:calc(100% - 150px);display:flex;flex-direction:column;background:var(--surface-card);border-radius:var(--radius-2xl);box-shadow:0 12px 32px color-mix(in srgb, var(--c-sand-24) 28%, transparent);border:1px solid color-mix(in srgb, var(--c-umber-41) 18%, transparent);font-family:var(--font-ui);color:var(--text);overflow:hidden}
.homes-styles[hidden]{display:none}
.homes-styles header{display:flex;align-items:center;gap:var(--sp-4);padding:9px var(--sp-6) 7px;background:linear-gradient(180deg,var(--surface-parchment),var(--c-cream-91));border-bottom:1px solid color-mix(in srgb, var(--c-umber-41) 15%, transparent)}
.homes-styles header h3{margin:0;font-size:var(--fs-base);flex:1}
.homes-styles header small{color:var(--c-sand-53);font-weight:600;white-space:nowrap}
.homes-styles .hb-close{border:none;background:transparent;font-size:var(--fs-xl);cursor:pointer;color:var(--c-sand-48);line-height:var(--lh-none)}
.homes-styles .hs-sel{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:var(--sp-4);padding:9px var(--sp-6);border-bottom:1px solid color-mix(in srgb, var(--c-umber-41) 12%, transparent)}
.homes-styles .hs-name strong{display:block;font-size:var(--fs-base)}
.homes-styles .hs-name small{color:var(--c-sand-53);font-size:var(--fs-xs)}
.homes-styles .hs-actions{display:flex;gap:var(--sp-3)}
.homes-styles .hs-actions button{border:1px solid color-mix(in srgb, var(--c-umber-41) 20%, transparent);background:var(--surface-bright);border-radius:var(--radius-md);padding:var(--sp-3) 11px;font-size:var(--fs-sm);font-weight:700;color:var(--text-brown);cursor:pointer}
.homes-styles .hs-actions button.primary{background:var(--c-blue-63);border-color:var(--c-blue-63);color:var(--text-inverse)}
.homes-styles .hs-actions button:disabled{opacity:.45;cursor:not-allowed}
.homes-styles .hs-house{margin:0;padding:var(--sp-3) var(--sp-6);display:flex;flex-wrap:wrap;align-items:baseline;gap:var(--sp-1) var(--sp-3);font-size:var(--fs-sm);color:var(--c-brown-53);border-bottom:1px solid color-mix(in srgb, var(--c-umber-41) 12%, transparent)}
.homes-styles .hs-house-link{border:0;background:transparent;padding:0;font:inherit;font-weight:700;color:var(--c-blue-63);text-decoration:underline;cursor:pointer}
.homes-styles .hs-note{margin:var(--sp-3) var(--sp-6) 0;font-size:var(--fs-sm);color:var(--c-brown-53)}
.homes-styles .hs-grid{flex:1;overflow:auto;isolation:isolate;display:grid;grid-template-columns:repeat(auto-fill,minmax(122px,1fr));gap:var(--sp-4);padding:var(--sp-5) var(--sp-6) var(--sp-6)}
.homes-styles .hs-tile{display:flex;flex-direction:column;gap:var(--sp-2);border:2px solid transparent;background:var(--surface-parchment);border-radius:var(--radius-lg);padding:var(--sp-2);cursor:pointer;text-align:left;font:inherit;color:var(--c-sand-33)}
.homes-styles .hs-tile:hover{border-color:var(--mood)}
.homes-styles .hs-tile.on{border-color:var(--c-orange-69);background:var(--status-warn-soft)}
.homes-styles .hs-tile.current .hs-label::after{content:" (yours)";color:var(--moss);font-weight:700}
.homes-styles .hs-tile.owned:not(.current) .hs-label::after{content:" (owned)";color:var(--c-blue-63);font-weight:700}
.homes-styles .hs-label{font-size:var(--fs-xs);font-weight:700;line-height:var(--lh-tight);padding:0 var(--sp-1)}
.homes-styles .hs-prev{display:block;height:64px;border-radius:var(--radius-md);overflow:hidden}
.homes-styles .hs-prev .hs-pic{width:100%;height:100%;display:block;pointer-events:none}
.homes-modes button{white-space:nowrap}
.homes-sign{position:absolute;left:50%;top:132px;transform:translateX(-50%);z-index:calc(var(--z-panel) + 10);width:200px;background:var(--surface-card);border-radius:var(--radius-2xl);box-shadow:0 12px 32px color-mix(in srgb, var(--c-sand-24) 28%, transparent);border:1px solid color-mix(in srgb, var(--c-umber-41) 18%, transparent);font-family:var(--font-ui);color:var(--text);overflow:hidden}
.homes-sign[hidden]{display:none}
.homes-sign header{display:flex;align-items:center;gap:var(--sp-4);padding:11px var(--sp-6) 9px var(--sp-10);background:linear-gradient(180deg,var(--surface-parchment),var(--c-cream-91));border-bottom:1px solid color-mix(in srgb, var(--c-umber-41) 15%, transparent)}
.homes-sign header h3{margin:0;font-size:var(--fs-base);flex:1}
.homes-sign .hb-close{border:none;background:transparent;font-size:var(--fs-xl);cursor:pointer;color:var(--c-sand-48);line-height:var(--lh-none)}
.homes-sign .hsd-body{display:flex;flex-direction:column;gap:7px;padding:var(--sp-9) var(--sp-10) var(--sp-10)}
.homes-sign .hsd-bt{display:flex;align-items:center;gap:5px;border:1px solid color-mix(in srgb, var(--c-umber-41) 20%, transparent);background:var(--surface-bright);border-radius:var(--radius-md);padding:var(--sp-3) var(--sp-6);font:inherit;font-size:var(--fs-md);font-weight:700;color:var(--text-brown);cursor:pointer;text-align:left}
.homes-sign .hsd-ic{flex:0 0 25px;height:25px;background:var(--hsd-ic) center/contain no-repeat}
.homes-sign .hsd-bt:hover,.homes-sign .hsd-bt:focus-visible{border-color:var(--mood);background:var(--c-cream-99b);outline:none;color:var(--c-orange-59)}
.homes-sign .hsd-bt:hover .hsd-ic,.homes-sign .hsd-bt:focus-visible .hsd-ic{background-image:var(--hsd-ic-h)}
.homes-sign .hsd-bt.off{color:var(--c-grey-69);cursor:not-allowed}
.homes-sign .hsd-bt.off,.homes-sign .hsd-bt.off:hover,.homes-sign .hsd-bt.off:focus-visible{border-color:color-mix(in srgb, var(--c-umber-41) 12%, transparent);background:var(--surface-card);color:var(--c-grey-69)}
.homes-sign .hsd-bt.off .hsd-ic,.homes-sign .hsd-bt.off:hover .hsd-ic,.homes-sign .hsd-bt.off:focus-visible .hsd-ic{background-image:var(--hsd-ic-d)}
@media (max-width:640px){.homes-styles{top:auto;bottom:106px;max-height:56%}.homes-styles .hs-grid{grid-template-columns:repeat(auto-fill,minmax(100px,1fr));gap:var(--sp-3);padding:var(--sp-4)}.homes-styles .hs-prev{height:52px}.homes-styles .hs-sel{padding:7px var(--sp-5)}}
`;

function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') node.className = v;
    else if (k === 'text') node.textContent = v;
    else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else if (v === true) node.setAttribute(k, '');
    else if (v !== false && v != null) node.setAttribute(k, v);
  }
  for (const child of [].concat(children)) if (child) node.append(child);
  return node;
}

function ensureUi(engine) {
  if (ui || typeof document === 'undefined') return ui;
  const root = document.getElementById('game-root');
  if (!root) return null;
  if (!document.getElementById('homes-feature-css')) {
    document.head.append(el('style', { id: 'homes-feature-css', text: CSS }));
  }
  // BUILDER: the banner, tray, floating actions and Place button (js/ui/home-builder.js).
  const builder = createHomeBuilder({ root, doc: document });
  const modes = el('div', { class: 'homes-modes', id: 'homes-modes', hidden: true });
  root.append(modes);
  ui = { root, bar: builder.bar, modes, builder };
  // #743: the Furniture Store button shows the store's state, however the store opened or closed (its own close, Esc, another sheet).
  const vendor = document.getElementById('vendor-panel');
  if (vendor && typeof MutationObserver === 'function') {
    new MutationObserver(() => { if (mode === 'decorate') renderBar(engine); }).observe(vendor, { attributes: true, attributeFilter: ['hidden', 'data-vendor'] });
  }
  return ui;
}

function swatchUrl(kind, key) {
  // Your apartment's own Apt Suite swatches (js/apartment-style.js).
  const apt = aptSwatchUrl(kind, key);
  if (apt) return apt;
  // The hall room's own (js/group-hall-style.js).
  const hall = hallSwatchUrl(kind, key);
  if (hall) return hall;
  const piece = swatchPiece(kind, key);
  return piece ? pieceUrl(piece) : '';
}

// ---------------------------------------------------------------------------
// Swatch stamping (client HandOfDecorator startStampingWall / Floor / Ceiling)
// ---------------------------------------------------------------------------

function beginStamping(engine, kind, key) {
  stamping = { kind, key };
  stampHover = null;
  placing = null;
  selected = null;
  destroyGhost();
  renderBar(engine);
  drawStampMarks(engine);
  publish(engine);
}

function stopStamping(engine) {
  if (!stamping && !stampHover) return;
  const previewing = Boolean(stamping && stampHover);
  stamping = null;
  stampHover = null;
  drawStampMarks(engine);
  if (previewing) redrawPreview(engine);
}

/** What a stamp would hit at a world point: one wall segment (its centre), a room's walls, the floor or the ceiling. */
function stampTargetAt(p) {
  const room = scene?.background?.room;
  if (!stamping || !room) return null;
  // I571: a Bog apartment's targets are each pod's own (bog-apartment.js bogPodRoomPlacement).
  if (Array.isArray(room.pods) && room.pods.length) return bogStampTargetAt(room.pods, stamping.kind, p);
  if (stamping.kind === 'wall') {
    const hit = wallTargetAt(room, p.x, p.y);
    return hit ? { kind: 'wall', segment: hit.segment, center: hit.center } : null;
  }
  return surfaceAt(room, p.x, p.y) === stamping.kind ? { kind: stamping.kind } : null;
}

/**
 * I571: what a stamp hits in a Bog apartment's pods: the pod (`podId`) and, for a wall, its section, as
 * wallTargetAt / surfaceAt find them in a room. PURE.
 */
export function bogStampTargetAt(pods, kind, p) {
  for (const pod of pods || []) {
    if (kind === 'wall') {
      const hit = wallTargetAt(pod, p.x, p.y);
      if (hit) return { kind: 'wall', segment: hit.segment, center: hit.center, podId: pod.podId };
      continue;
    }
    if (surfaceAt(pod, p.x, p.y) === kind) return { kind, podId: pod.podId };
  }
  return null;
}

/**
 * I571: the rects a Bog stamp lights: in "This room" the hit pod's only, else every pod's (the whole
 * apartment takes it); a section's centre lights that section. PURE.
 */
export function bogStampRects(pods, hover, scope = 'all') {
  if (!hover) return [];
  const out = [];
  for (const pod of pods || []) {
    if (scope === 'room' && pod.podId !== hover.podId) continue;
    if (hover.kind === 'wall') out.push(...(hover.center ? pod.walls.filter((t) => t.segment === hover.segment) : pod.walls));
    else if (pod[hover.kind]?.w > 0) out.push(pod[hover.kind]);
  }
  return out;
}

/** The glow over the target: the single segment when in its centre, else the whole room. */
function drawStampMarks(engine) {
  const marks = scene?.background?.marks;
  if (!marks || marks.destroyed) return;
  marks.clear();
  const room = scene.background.room;
  if (!stamping || !stampHover || !room) return;
  const rects = Array.isArray(room.pods) && room.pods.length
    ? bogStampRects(room.pods, stampHover, bogPaintScope)
    : stampHover.kind === 'wall'
      ? (stampHover.center ? room.walls.filter((t) => t.segment === stampHover.segment) : room.walls)
      : [room[stampHover.kind]];
  for (const r of rects) {
    marks.rect(r.x + 2, r.y + 2, r.w - 4, r.h - 4).fill({ color: 0xffe28a, alpha: 0.16 });
    marks.rect(r.x + 2, r.y + 2, r.w - 4, r.h - 4).stroke({ width: 4, color: 0xffd34d, alpha: 0.9 });
  }
}

/**
 * Apply the picked swatch where the pointer is. #813 (Austin 2026-11-29: "keep"): the swatch stays
 * picked after a stamp, until another is picked, Esc, a tab change or Decorate closes, so a room can
 * be papered segment after segment. Glitch dropped it after every stamp (HandOfDecorator.as 750-766
 * setWall -> stopStamping); inventions entry decorate-swatch-stays-picked.
 */
function stampAt(engine, p) {
  const hit = stampTargetAt(p);
  if (!hit) return null;
  const { kind, key } = stamping;
  return applySwatch(engine, kind, key, { ...(hit.kind === 'wall' && hit.center ? { segment: hit.segment } : {}), ...(hit.podId ? { podId: hit.podId } : {}) });
}

/** Two stamp targets paper the same thing: one segment's centre, the whole room's walls, the floor or the ceiling. */
function sameStampTarget(a, b) {
  if (!a || !b || a.kind !== b.kind) return false;
  // I571: in "This room", another pod is another target.
  if (bogPaintScope === 'room' && (a.podId || b.podId) && a.podId !== b.podId) return false;
  if (a.kind !== 'wall') return true;
  if (Boolean(a.center) !== Boolean(b.center)) return false;
  return !a.center || a.segment === b.segment;
}

/**
 * A tap with a swatch picked (#813, Austin 2026-11-29: "preview"). A touch screen has no hover, so
 * the first tap lights the target the way the cursor's glow did (HandOfDecorator.as 2144-2151: the
 * one section, or the whole wall, by wallTargetAt's 45 px rule) and shows the paper on it; a second
 * tap on the same target applies it, a tap elsewhere moves the preview (off the target, it goes). The mouse
 * still stamps on the click. Returns 'preview', 'applied' or null (not a target).
 */
function tapStamp(engine, p) {
  const hit = stampTargetAt(p);
  if (!hit) {
    // Off the target: the preview goes, the swatch stays picked.
    if (stampHover) {
      stampHover = null;
      drawStampMarks(engine);
      redrawPreview(engine);
    }
    return null;
  }
  if (sameStampTarget(hit, stampHover)) {
    stampAt(engine, p);
    stampHover = null;
    drawStampMarks(engine);
    redrawPreview(engine);
    engine.setData('homeStampTap', 'applied');
    return 'applied';
  }
  stampHover = hit;
  drawStampMarks(engine);
  redrawPreview(engine);
  engine.setData('homeStampTap', 'preview');
  return 'preview';
}

// ---------------------------------------------------------------------------
// Change Style (players/inc_houses.js houses_style_choices / houses_style_set,
// client HouseStylesDialog.as). Picking a style shows it on the street behind
// the dialog (the client's lightbox showed the style's main image); Change asks
// the source's confirm and charges level x 10 iMG (at least 40).
// ---------------------------------------------------------------------------

/** The style drawn on the street: the one being looked at in the dialog, else yours. */
function shownStreetStyle(engine) {
  return stylePreview || currentStreetStyle(engine);
}

/** The yard style drawn behind the house: the one being looked at in the dialog, else yours. */
function shownYardStyle(engine) {
  return yardPreview || currentYardStyle(engine);
}

/** Change Style here: the yard's inside the house, the street's outside. */
function styleRoom() {
  return inHouse() ? 'yard' : 'street';
}

function currentStyleHere(engine) {
  return styleRoom() === 'yard' ? currentYardStyle(engine) : currentStreetStyle(engine);
}

function styleText() {
  return styleRoom() === 'yard' ? YARD_STYLE_TEXT : STYLE_TEXT;
}

function styleChoicesHere(engine) {
  return styleRoom() === 'yard'
    ? yardStyleChoices(currentYardStyle(engine), engine.pc.level, ownedYardStyles)
    : styleChoices(currentStreetStyle(engine), engine.pc.level, ownedStreetStyles);
}

/** QA: &homestreetstyle=<GSJS exterior key> sets the street style once, free. */
function qaStreetStyle(engine) {
  if (styleDemoDone) return;
  const key = String(engine.param?.('homestreetstyle') || '');
  if (!key) return;
  styleDemoDone = true;
  if (STREET_STYLE_BY_KEY[key]?.built) streetStyle = key;
}

function hexColor(c) {
  return `#${Number(c).toString(16).padStart(6, '0')}`;
}

function decoImageUrl(name) {
  return name.endsWith('.svg') ? `${DECO}${name}` : `${DECO}${name}.webp`;
}

/** How much of the street a style's tile shows above the walk line (stylePreviewEl). */
export const PREVIEW_SPAN = 470;

/**
 * A style's tile picture as boxes in percent of the tile (G954, #471): the tile is 64 px tall on a
 * desktop and 52 px on a phone (the max-width 640 rule), and the pieces were placed in pixels for
 * 64 while the field and bands were percent, so on a phone every piece stood a fifth higher than
 * its field, over a strip of sky. Pure: { field, parts } with parts in drawing order (back to
 * front, the field before the `near` pieces): { band: true, bottom, height, color, alpha } and
 * { s, left, bottom, height, flip, lum, alpha, near? }, every length a percent of the height.
 */
export function stylePreviewLayout(look) {
  const pct = (v) => (v * 100) / PREVIEW_SPAN;
  const { depth, rise } = landscapeGeometry(look, OLD_STREET_GROUND_Y);
  const field = pct(depth);
  const lumOf = (tint) => (tint == null ? 1 : (((tint >> 16) & 255) * 0.3 + ((tint >> 8) & 255) * 0.59 + (tint & 255) * 0.11) / 255);
  const parts = [];
  look.layers.forEach((layer, li) => {
    // Its ground first (layerGround), as the street draws it.
    const lg = layerGround(look, layer);
    if (lg) parts.push({ band: true, bottom: 0, height: pct(OLD_STREET_GROUND_Y - lg.y + rise), color: lg.color, alpha: 1 });
    if (layer.band) {
      parts.push({ band: true, bottom: field + pct(Math.max(0, RECIPE_FIELD_TOP - layer.band.y - layer.band.h)), height: pct(Math.max(1, layer.band.h)), color: layer.band.color, alpha: layer.band.alpha ?? 1 });
      return;
    }
    const item = (layer.items || []).find((row) => !row.hang && !row.flipY);
    if (!item) return;
    const height = Math.min(120, pct(item.h * item.scale));
    const bottom = Math.max(0, pct(OLD_STREET_GROUND_Y - item.y + rise));
    [0.22, 0.72].forEach((at, n) => {
      if (look.layers.length > 3 && li === 0 && n === 1) return;
      parts.push({ s: item.s, left: (at + (li % 2) * 0.08) * 100, bottom, height, flip: n === 1, lum: lumOf(item.tint ?? layer.tint), alpha: item.alpha ?? null });
    });
  });
  // What stands in the field (near rows with `inField`): its two tallest pieces, where they stand.
  const dim = lumOf(look.nearTint);
  (look.near || [])
    .filter((row) => Number.isFinite(row.inField) && !(row.on > 0) && row.h * row.scale > 100)
    .sort((x, y) => y.h * y.scale - x.h * x.scale)
    .filter((row, n, rows) => rows.findIndex((other) => other.s === row.s) === n)
    .slice(0, 2)
    .forEach((row, n) => {
      parts.push({ s: row.s, left: n ? 70 : 38, bottom: pct(-nearFeetY(row, 0, depth)), height: Math.min(120, pct(row.h * row.scale)), flip: false, lum: dim, alpha: null, near: true });
    });
  return { field, parts };
}

/** The tiles' canvases (#659, js/ui/style-tile-paint.js), made on first use. */
let stylePainter = null;
const tilePainter = () => (stylePainter ||= createTilePainter({
  doc: document,
  urlFor: (s) => (typeof globalThis.groddleDataUrl === 'function' ? globalThis.groddleDataUrl(decoImageUrl(s)) : decoImageUrl(s)),
}));

/**
 * A small picture of a style for its tile: the sky as the box's gradient, then its field, bands and
 * a few of its decos (stylePreviewLayout) painted into the tile's one canvas (#659: no stack of
 * full-size <img>, which an iPad left blank). paintStylePreviews paints it once the tile is laid out.
 */
function stylePreviewEl(look) {
  const box = el('span', { class: 'hs-prev', 'aria-hidden': 'true' });
  box.style.background = `linear-gradient(${look.sky.map(hexColor).join(',')})`;
  box.append(tilePainter().canvasFor(look));
  return box;
}

/** Paints the dialog's tiles whose canvas is new or changed size (a re-render reuses the painted ones). */
function paintStylePreviews(choices) {
  if (!stylePainter) return;
  const entries = choices.map((row) => ({ look: row.look, layout: { ...stylePreviewLayout(row.look), fieldColor: row.look.field } }));
  const go = () => stylePainter.paint(entries, globalThis.devicePixelRatio || 1).catch(() => {});
  if (typeof requestAnimationFrame === 'function') requestAnimationFrame(go);
  else go();
}

function ensureStylesUi(engine) {
  if (!ensureUi(engine)) return null;
  if (!ui.styles) {
    ui.styles = el('section', { class: 'homes-styles', id: 'homes-styles', hidden: true, role: 'dialog', 'aria-label': STYLE_TEXT.title });
    ui.root.append(ui.styles);
  }
  return ui.styles;
}

function openStyleDialog(engine) {
  const ctx = engine.homeContext?.() || {};
  if (!ctx.inHome || (scene?.room !== 'street' && !inHouse()) || scene.construction) {
    engine.toast(STYLE_TEXT.notAtHome, 2200);
    return false;
  }
  if (mode) setMode(engine, null);
  stylePick = currentStyleHere(engine);
  const box = ensureStylesUi(engine);
  if (!box) return false;
  box.hidden = false;
  renderStyleDialog(engine);
  publish(engine);
  return true;
}

function closeStyleDialog(engine) {
  if (ui?.styles) ui.styles.hidden = true;
  stylePick = null;
  const had = stylePreview || yardPreview;
  const redraw = (stylePreview && stylePreview !== currentStreetStyle(engine)) || (yardPreview && yardPreview !== currentYardStyle(engine));
  stylePreview = null;
  yardPreview = null;
  if (had && redraw) engine.refreshHomeScene?.();
  publish(engine);
}

/** Click a style: it goes up on the street (or the yard) behind the dialog. */
function pickStyle(engine, key) {
  const yard = styleRoom() === 'yard';
  if (!(yard ? YARD_STYLE_BY_KEY : STREET_STYLE_BY_KEY)[key]?.built) return false;
  stylePick = key;
  const show = key === currentStyleHere(engine) ? null : key;
  if (show !== (yard ? yardPreview : stylePreview)) {
    if (yard) yardPreview = show;
    else stylePreview = show;
    engine.refreshHomeScene?.();
  }
  renderStyleDialog(engine);
  publish(engine);
  return true;
}

function confirmStyle(engine, key) {
  const { cost, choices } = styleChoicesHere(engine);
  const chosen = choices.find((row) => row.key === key);
  const yard = styleRoom() === 'yard';
  // #1316 (I485): owned styles switch back immediately for free, like Wardrobe.
  if (chosen?.owned) return yard ? applyYardStyle(engine, key) : applyStreetStyle(engine, key);
  const text = styleText();
  confirmDialog(engine, {
    title: text.confirmTitle,
    kicker: text.button,
    beats: [{ text: confirmText(cost, styleRoom()), response: text.yes }],
    yes: text.yes,
    no: text.no,
    onYes: () => (yard ? applyYardStyle(engine, key) : applyStreetStyle(engine, key)),
  });
}

/** houses_style_set inside the house: take the iMG (0 if owned), keep the rooms, furniture and yard, redraw the yard. */
function applyYardStyle(engine, key) {
  const ctx = engine.homeContext?.() || {};
  const state = { yardStyle: currentYardStyle(engine), ownedYardStyles };
  const result = switchYardStyle(state, engine.pc, key, { atHome: Boolean(ctx.inHome && inHouse()) });
  if (!result.ok) {
    engine.toast(result.msg, 2400);
    renderStyleDialog(engine);
    return result;
  }
  yardStyle = key;
  ownedYardStyles = result.ownedYardStyles;
  yardPreview = null;
  if (ui?.styles) ui.styles.hidden = true;
  stylePick = null;
  engine.pushActivity(result.cost > 0
    ? `Your yard is now ${result.label}. That took ${result.cost.toLocaleString()} iMG.`
    : `Your yard is now ${result.label} (from your style library).`);
  engine.updateHud();
  engine.save();
  publish(engine);
  engine.refreshHomeScene?.();
  publish(engine);
  return result;
}

/** houses_style_set: take the iMG (0 if owned), keep the house, yard, furniture and cultivations, redraw the street. */
function applyStreetStyle(engine, key) {
  const ctx = engine.homeContext?.() || {};
  const state = { streetStyle: currentStreetStyle(engine), ownedStreetStyles };
  const result = switchStreetStyle(state, engine.pc, key, { atHome: Boolean(ctx.inHome && scene?.room === 'street') });
  if (!result.ok) {
    engine.toast(result.msg, 2400);
    renderStyleDialog(engine);
    return result;
  }
  streetStyle = key;
  ownedStreetStyles = result.ownedStreetStyles;
  stylePreview = null;
  if (ui?.styles) ui.styles.hidden = true;
  stylePick = null;
  engine.pushActivity(result.cost > 0
    ? `Your street is now ${result.label}. That took ${result.cost.toLocaleString()} iMG.`
    : `Your street is now ${result.label} (from your style library).`);
  engine.updateHud();
  engine.save();
  publish(engine);
  engine.refreshHomeScene?.();
  publish(engine);
  return result;
}

/** #1046: the Change Style window's Change your house: this window shuts and the house's Customize window opens. */
function openHouseFromStyle(engine) {
  closeStyleDialog(engine);
  return openHouseCustomize(engine);
}

function renderStyleDialog(engine) {
  const box = ui?.styles;
  if (!box || box.hidden) return;
  const STYLE = styleText();
  const { cost, choices } = styleChoicesHere(engine);
  const img = Math.floor(engine.pc.imagination || 0);
  const pick = choices.find((row) => row.key === stylePick) || choices.find((row) => row.isCurrent);
  const pickCost = pick ? (pick.owned ? 0 : cost) : cost;
  const short = img < pickCost;
  box.setAttribute('aria-label', STYLE.title);
  const header = el('header', {}, [
    el('h3', { text: STYLE.title }),
    el('small', { text: `◉ ${img.toLocaleString()} iMG` }),
    el('button', { class: 'hb-close', type: 'button', 'aria-label': 'Close', text: '×', onclick: () => closeStyleDialog(engine) }),
  ]);
  const sel = el('div', { class: 'hs-sel' }, [
    el('div', { class: 'hs-name' }, [
      el('strong', { text: pick?.label || '' }),
      el('small', { text: pick?.isCurrent ? `Your ${styleRoom()} now` : pick?.owned ? 'Owned: switch anytime for free' : 'Shown behind this window' }),
    ]),
    el('div', { class: 'hs-actions' }, [
      el('button', {
        type: 'button',
        class: 'primary',
        id: 'homes-style-change',
        disabled: !pick || pick.isCurrent || short,
        title: !pick?.isCurrent && short ? STYLE_TEXT.needImg : '',
        text: pick?.isCurrent ? STYLE_TEXT.change : changeForLabel(pickCost),
        onclick: () => confirmStyle(engine, pick.key),
      }),
      el('button', { type: 'button', id: 'homes-style-cancel', text: STYLE_TEXT.cancel, onclick: () => closeStyleDialog(engine) }),
    ]),
  ]);
  const note = !pick?.isCurrent && short ? el('p', { class: 'hs-note', text: STYLE_TEXT.needImg }) : null;
  const grid = el('div', { class: 'hs-grid' }, choices.map((row) => el('button', {
    type: 'button',
    class: `hs-tile${row.key === pick?.key ? ' on' : ''}${row.isCurrent ? ' current' : ''}${row.owned ? ' owned' : ''}`,
    'data-home-style': row.key,
    title: row.label,
    onclick: () => pickStyle(engine, row.key),
  }, [stylePreviewEl(row.look), el('span', { class: 'hs-label', text: row.label })])));
  // #1046: Change Style is the street's; the house is changed on its own (the house's Customize window).
  const house = styleRoom() === 'street'
    ? el('p', { class: 'hs-house' }, [
      el('span', { text: STYLE_TEXT.houseNote }),
      el('button', { type: 'button', id: 'homes-style-house', class: 'hs-house-link', text: STYLE_TEXT.houseLink, onclick: () => openHouseFromStyle(engine) }),
    ])
    : null;
  const scrollTop = box.querySelector('.hs-grid')?.scrollTop || 0;
  box.replaceChildren(header, ...(house ? [house] : []), sel, ...(note ? [note] : []), grid);
  grid.scrollTop = scrollTop;
  paintStylePreviews(choices);
}

/** #808: how long the Glitch is off the floor before the row fades (a step down a floor's edge is not a jump). */
export const MODES_AIR_FADE_MS = 80;

/**
 * #808 (Austin 2026-12-11, ours): the Decorate / Cultivate / Change Style row hid half the crack in the floor
 * above (1440x727 Modern), so it fades while the Glitch is in the air (a jump or a fall, not a ladder) and
 * comes back on landing. PURE: is the row out of the way now? `airSince` is when the Glitch left the floor.
 */
export function modesAirborne(player, airSince, now) {
  if (!player || player.onGround !== false || player.climbing) return false;
  return airSince != null && now - airSince >= MODES_AIR_FADE_MS;
}

let modesAirSince = null;

function syncModesAir(engine, now) {
  const row = ui?.modes;
  if (!row) return;
  const p = engine.player;
  const up = Boolean(p) && p.onGround === false && !p.climbing;
  if (!up) modesAirSince = null;
  else if (modesAirSince == null) modesAirSince = now;
  const air = !row.hidden && modesAirborne(p, modesAirSince, now);
  if (row.classList.contains('is-airborne') === air) return;
  row.classList.toggle('is-airborne', air);
  engine.setData?.('homeModesAir', air ? '1' : '0');
}

function renderModes(engine) {
  if (!ensureUi(engine)) return;
  const ctx = engine.homeContext?.() || {};
  const atHome = Boolean(ctx.inHome && scene);
  ui.modes.hidden = !atHome || Boolean(mode) || Boolean(scene.construction);
  if (!atHome || scene.construction) return;
  // The Vine Radio nudge: on the home street only, one pulse, then the note until it clears.
  const nudged = Boolean(cultivateNudge.text) && scene.room !== 'interior';
  const pulse = nudged && !cultivateNudge.pulsed;
  if (pulse) cultivateNudge.pulsed = true;
  const yardButtons = [
    el('button', { type: 'button', id: 'homes-cultivate-btn', class: `${nudged ? 'is-nudged' : ''}${pulse ? ' is-nudge-pulse' : ''}`.trim(), text: 'Cultivate', onclick: () => setMode(engine, 'cultivate') }),
    // HouseSignDialog.as: the street sign's (in the yard, the Magic Rock's) "Change Style" button.
    el('button', { type: 'button', id: 'homes-style-btn', text: STYLE_TEXT.button, onclick: () => openStyleDialog(engine) }),
  ];
  ui.modes.replaceChildren(
    ...(scene.room === 'interior'
      ? [
        el('button', { type: 'button', id: 'homes-decorate-btn', text: 'Decorate', onclick: () => { tab = decorateButtonTab(inApartment(), tab); setMode(engine, 'decorate'); } }),
        // The house's back yard: cultivate it and change its style from inside (not on Tower floors).
        ...(inHouse() ? yardButtons : []),
        // Your apartment: Cultivate its balcony's bed, and Change Style its room (Austin 2026-12-01, #854):
        // Decorate on the Walls tab, the house's swatches and its own (js/apartment-style.js).
        // #1572 (Austin 2026-12-19, Explainer dec-19-afternoon-check call 7): a Bog apartment's opens on
        // the Layout tab, so its pod layouts are the first thing seen there.
        // Lane treeyard: your treehouse: Cultivate its yard.
        ...(inTreehouse() ? [yardButtons[0]] : []),
        ...(inApartment() ? [yardButtons[0], el('button', { type: 'button', id: 'homes-apt-style-btn', text: STYLE_TEXT.button, title: inBogApartment() ? BOG_APARTMENT_TEXT.styleTip : APARTMENT_ROOM_TEXT.styleTip, onclick: () => { tab = aptStyleTab(); setMode(engine, 'decorate'); } })] : []),
      ]
      : [...yardButtons, ...(nudged ? [el('p', { class: 'homes-nudge', id: 'homes-cultivate-nudge', role: 'status', text: cultivateNudge.text })] : [])])
  );
}

/**
 * BUILDER (js/ui/home-builder.js): Decorate and Cultivate as the 2012 client drew them, over a
 * room that fills the stage: the banner (DecorateToolbarUI / CultToolbarUI), the tray in the pack's
 * place (the furniture bag and the swatch tabs, or the cultivation picker), the actions by the
 * selected piece and the Place button under what you carry. This builds the model; the module draws.
 */
function renderBar(engine) {
  if (!ensureUi(engine)) return;
  renderModes(engine);
  if (!mode) {
    ui.builder.render(null);
    reserveBannerZone(engine, true);
    return;
  }
  ui.builder.render(mode === 'decorate' ? decorateModel(engine) : cultivateModel(engine));
  syncFloating(engine, true);
}

/** #1572 (Austin 2026-12-19, Explainer dec-19-afternoon-check call 7): the tab an apartment's Change Style opens on. PURE. */
export function aptStyleTabFor(bog) {
  return bog ? 'layout' : 'wall';
}

/**
 * #1681 (Osprey): in an apartment the Decorate button and Change Style both open Decoration Mode, and
 * the tab Change Style left (Walls or Layout) was kept, so the two buttons opened the same thing. In an
 * apartment Decorate opens on the Furniture tab (PackDisplayManager's tab for entering Decoration
 * Mode) and Change Style on its own tab. Elsewhere the last tab is kept. PURE.
 */
export function decorateButtonTab(apartment, current) {
  return apartment ? 'furniture' : current;
}

function aptStyleTab() {
  return aptStyleTabFor(inBogApartment());
}

/** The tray tabs while decorating (PackTabberUI: Inventory, Furniture, Walls, Floors, Ceilings). */
const DECOR_TABS = Object.freeze([['pack', 'Pack'], ['furniture', 'Furniture'], ['wall', 'Walls'], ['floor', 'Floors'], ['ceiling', 'Ceilings']]);

/**
 * The tabs here. Your apartment (js/apartment.js) has the house's, its Walls, Floors and Ceilings too
 * (Austin 2026-12-01, #854; js/apartment-style.js): ours, Glitch's apartments had no Decorate at all.
 * PURE.
 */
export function decorTabsFor() {
  return DECOR_TABS;
}

function decorTabs(engine = null) {
  // Your treehouse: its walls, floor and ceiling are its art's (no swatches; Glitch's old houses had no Decorate at all).
  if (inTreehouse()) return decorTabsFor().filter(([id]) => id === 'pack' || id === 'furniture');
  const base = decorTabsFor();
  if (inBogApartment()) return [...base, ['layout', 'Layout']];
  if (!inApartment() && !inTower() && testerLabUnlockedTier(engine) >= 3) {
    return [...base, ['frame', 'Frames']];
  }
  return base;
}

/** The banner's buttons while decorating: DecorateToolbarUI Expand / Un-expand, the Tower's floors, the store. */
function decorateBannerActions(engine) {
  // #1342 (I495): standard apartments offer the one-time 500-currant electrical contractor upgrade to conceal the bare ceiling bulb & wire,
  // unlocking a free hide/show toggle anytime in Apartment Customize/Decorate.
  if (inApartment() && !inBogApartment()) {
    const owned = decor?.electricalWorkOwned === true;
    const hidden = decor?.bareBulbHidden === true;
    if (!owned) {
      return [{
        label: `Remove Stock Bulb (${currantsText(APT_ELECTRICAL_WORK_COST)})`,
        title: `Electrical Work: pay ${APT_ELECTRICAL_WORK_COST} currants once to remove the stock dangling bulb, wire, and wall switch, unlocking a free toggle anytime.`,
        attrs: { 'data-apt-electrical': 'buy' },
        onClick: () => buyApartmentElectricalWorkFor(engine),
      }];
    }
    return [{
      label: hidden ? 'Restore stock bulb' : 'Remove stock bulb',
      pressed: hidden,
      title: hidden
        ? 'Restore the stock ceiling bulb, wire, and wall switch (free).'
        : 'Remove the stock ceiling bulb, wire, and wall switch completely (free).',
      attrs: { 'data-apt-electrical': hidden ? 'show' : 'hide' },
      onClick: () => toggleApartmentBareBulbFor(engine),
    }];
  }
  // I581: everything your Bog apartment came with, in one list to show or hide (builtinsPop).
  if (inBogApartment()) {
    return [{
      label: FIXTURE_TEXT.list,
      pressed: builtinsOpen,
      title: FIXTURE_TEXT.listTip,
      attrs: { 'data-bog-list': '1', 'aria-expanded': String(builtinsOpen) },
      onClick: (e) => toggleBuiltinsList(engine, e?.detail === 0),
    }];
  }
  // Your treehouse: no Expand (its size is its art's), no floors.
  if (inApartment() || inTreehouse()) return [];
  if (inTower()) {
    const state = towerApi.state();
    const costs = towerApi.expandCosts();
    const items = Object.entries(costs.items || {}).map(([cls, n]) => `${n} ${nameOfItem(cls)}`);
    const workRows = Object.entries(costs.work || {}).map(([cls, n]) => `${n} units with a ${nameOfItem(cls)}`);
    // #789 (Austin 2026-11-30): Classic draws Glitch's own button, Modern keeps its own; the skin's
    // stylesheet shows one (style.css / classic.css .hb-skin-*), so a skin switch needs no redraw.
    const off = !costs.count || costs.locked;
    const classic = {
      // DecorateToolbarUI.as 125-144: "Add floor" with the expand_floor art over it, opening
      // HouseExpandDialog TYPE_FLOOR (322-336) whatever the tower's state: the dialog says why.
      label: TOWER_FLOOR_DIALOG.button,
      art: 'expand_floor',
      chip: costs.locked ? TOWER_FLOOR_DIALOG.chip : '',
      className: 'hb-skin-classic hb-art-bt',
      title: costs.locked ? TOWER_FLOOR_DIALOG.buildingNote : !costs.count ? `${TOWER_FLOOR_DIALOG.max} ${TOWER_FLOOR_DIALOG.maxCount}` : `${towerApi.label()} has ${state.floors} of ${TOWER_CONFIG.MAX_FLOORS} floors. Add one: see what it takes.`,
      attrs: {
        'data-tower-expand': '1',
        'data-tower-add-floor': costs.locked ? 'building' : costs.count ? 'ready' : 'max',
        'aria-disabled': off ? 'true' : false,
        'aria-describedby': off ? 'homes-banner-note' : false,
        'aria-haspopup': 'dialog',
        'aria-controls': 'homes-expand',
      },
      onClick: () => openHouseExpandDialog(engine, 'tower'),
    };
    return [{
      label: costs.locked ? 'A floor is under construction' : costs.count ? 'Build a New Floor' : 'As tall as it gets',
      primary: true,
      className: 'hb-skin-modern',
      disabled: !costs.count || costs.locked,
      title: `${towerApi.label()} has ${state.floors} of ${TOWER_CONFIG.MAX_FLOORS} floors. Each new floor is a project at the Workbench on the floor under construction.${costs.count && !costs.locked ? ` The next floor will cost ${[...items, ...workRows].join(', ')}.` : ''}`,
      attrs: { 'data-tower-expand': '1', 'aria-haspopup': 'dialog', 'aria-controls': 'homes-expand' },
      // A player (12-05): one click started the floor, before you saw what it takes. Modern opens the
      // same cost dialog as Classic (HouseExpandDialog TYPE_FLOOR, DecorateToolbarUI.as 322-336), whose
      // "Click here to get going!" starts it (houses_expand_tower, inc_houses.js 1579-1589).
      onClick: () => openHouseExpandDialog(engine, 'tower'),
    }, classic];
  }
  const quote = quoteHouseExpansion(floors, houseDecor, engine.inv);
  const many = floorCount(floors) > 1;
  const about = many
    ? `Your house is ${decor.wallSegments} wall segments wide (the most is 20) and ${floorCount(floors)} floors high. The next segment goes on every floor and takes ${itemsText(quote.items)}.`
    : `Your house is ${decor.wallSegments} wall segments wide (the most is 20). Each extra segment takes one Wall Segment, made with a Construction Tool.`;
  return [
    {
      // #687: Expand always opens HouseExpandDialog (DecorateToolbarUI.as 319-320), which says what the
      // next segment takes and what you hold; its own button does the expanding.
      label: 'Expand',
      icon: '↔',
      title: about,
      attrs: { 'data-home-expand': 'house', 'aria-haspopup': 'dialog', 'aria-controls': 'homes-expand' },
      onClick: () => openHouseExpandDialog(engine),
    },
    { label: UNEXPAND_TEXT.button, attrs: { 'data-home-unexpand': 'house' }, onClick: () => confirmUnexpand(engine) },
  ];
}

/** #789: the reason Classic's Add floor can't start a floor now ('' when it can, or outside a Tower). Ours: Glitch's button had no off state. */
function towerAddFloorNote() {
  if (!inTower()) return '';
  const costs = towerApi.expandCosts();
  if (costs.locked) return TOWER_FLOOR_DIALOG.buildingNote;
  return costs.count ? '' : TOWER_FLOOR_DIALOG.maxCount;
}

function decorateModel(engine) {
  const tabs = decorTabs(engine);
  const tabId = tabs.some(([id]) => id === tab) ? tab : 'furniture';
  const model = {
    mode: 'decorate',
    title: BUILDER_TEXT.decorateTitle,
    // The Pack tab's hint line says how things go down and come back up (Austin 2026-11-01).
    hint: tab === 'pack' ? BUILDER_TEXT.packHint : inTower() ? `${towerApi.floorTitle()} · ${BUILDER_TEXT.decorateHint}` : inBogApartment() ? BOG_APARTMENT_TEXT.decorateNote : inApartment() ? APARTMENT_ROOM_TEXT.decorateNote : inTreehouse() ? TREEHOUSE_TEXT.decorateNote : BUILDER_TEXT.decorateHint,
    closeLabel: 'Leave Decoration Mode',
    onClose: () => setMode(engine, null),
    bannerActions: [...decorateBannerActions(engine), ...arrangeBannerActions(engine)],
    // #789: why Classic's Add floor is off, hung under the banner (report #182's note); Modern's own
    // button says it in its label, so the note is Classic's only. ARRANGE: else, without Nudgery II, what teaches the greyed tools.
    bannerNote: towerAddFloorNote() || arrangeNote(engine),
    bannerNoteClass: towerAddFloorNote() ? 'hb-skin-classic' : 'hb-arrange-note',
    // The Pack tab's tooltip says what it is for, as its footer does.
    tabs: tabs.map(([id, label]) => ({ id, label, title: id === 'pack' ? BUILDER_TEXT.packNote : '' })),
    tab: tabId,
    tabsLabel: 'Decorate with',
    onTab: (id) => {
      tab = id;
      stopStamping(engine);
      // PackDisplayManager: leaving a swatch tab leaves its preview.
      redrawPreview(engine);
      renderBar(engine);
    },
    trayLabel: 'Decoration tray',
    // The Furniture Store, by the furniture it sells (the original reached it from the house's menu).
    // Ours (#743, Austin's ruling 2026-11-26): a toggle, pressed while the store is open; a tap closes it.
    footActions: [
      { label: 'Furniture Store', pressed: storeOpen(engine), attrs: { 'data-home-store': '1' }, onClick: () => toggleStore(engine) },
      {
        label: decor?.quietDecor ? 'Quiet finished decor: On' : 'Quiet finished decor: Off',
        pressed: Boolean(decor?.quietDecor),
        title: 'Hide hover highlights and accidental prompts on purely decorative pieces outside Decorate mode while keeping lamps, cabinets, refrigerators, seats, bookshelves, Snap frames, doors, rugs, and machines interactive.',
        attrs: { 'data-home-quiet-decor': decor?.quietDecor ? 'on' : 'off' },
        onClick: () => toggleQuietDecorFor(engine),
      },
    ],
  };
  if (tabId === 'pack') {
    // The pack itself, in the tray's panel as the other tabs show their tiles (PackTabberUI's Inventory
    // tab showed the pack where the furniture bag shows; Austin 2026-11-01: "the pack tab doesn't show
    // the packed items within its tab"). The row stays game.js's own, docked over the panel
    // (js/ui/home-builder.js renderDock), so its clicks, drags, bags, menus and search all still work.
    const node = typeof document !== 'undefined' ? document.getElementById('pack-bar') : null;
    if (!node) return { ...model, panelHidden: true, note: BUILDER_TEXT.packNote };
    return {
      ...model,
      dock: { node, scroller: document.getElementById('pack-scroll'), owns: 'pack-row' },
      stripKey: 'pack',
      note: BUILDER_TEXT.packNote,
    };
  }
  if (tabId === 'furniture') return { ...model, ...furnitureTray(engine) };
  if (tabId === 'layout' && inBogApartment()) return { ...model, ...bogLayoutTray(engine) };
  if (tabId === 'frame') return { ...model, ...frameTray(engine) };
  return { ...model, ...swatchTray(engine, tabId) };
}

/** Froughtful Villa Bog Apartment interior layout switcher (Twin-Pod, Stacked Cavern, Grand 3-Pod). */
function bogLayoutTray(engine) {
  const current = resolveBogStyle(decor, aptAt, showroomActive ? null : (engine?.param?.('bogstyle') || null));
  const tiles = BOG_APARTMENT_STYLES.map((id) => {
    const meta = BOG_STYLE_META[id];
    return {
      kind: 'swatch',
      swatch: meta.preview,
      label: meta.shortName,
      on: current === id,
      title: `${meta.name}: ${meta.desc}`,
      attrs: { 'data-bog-layout': id },
      onActivate: () => {
        const res = setBogApartmentLayout(decor, id);
        if (!res.ok) {
          if (res.msg) engine.toast?.(res.msg, 2600);
          return;
        }
        engine.playSound?.('UI_TOGGLE', { volume: 0.45 });
        engine.pushActivity?.(`You changed your Bottletree apartment layout to ${meta.name}.`);
        engine.save?.();
        engine.refreshHomeScene?.();
        renderBar(engine);
        publish(engine);
      },
    };
  });
  return {
    stripLabel: 'Bottletree apartment layouts',
    stripKey: 'bog-layout',
    groups: [{ heading: 'Bottletree Pod Layouts', tiles }],
    filters: [],
    filter: 'all',
    filtersLabel: 'Bottletree layouts',
    // #1715: the way out, for the layout shown, and the built-in things back where they started.
    trayActionsLabel: FIXTURE_TEXT.exitLabel,
    trayActions: [
      ...FIXTURE_EXITS.map((exit) => ({
        label: FIXTURE_TEXT[exit],
        title: FIXTURE_TEXT[`${exit}Tip`],
        pressed: exitOf(bogStyleSpec(current), decor?.bogFixtures?.[current]) === exit,
        attrs: { 'data-bog-exit': exit },
        onClick: () => setBogExitFor(engine, exit),
      })),
      ...(['door', 'switch', 'lights', 'shelves'].some((kind) => decor?.bogFixtures?.[current]?.[kind]) ? [{ label: FIXTURE_TEXT.putBack, title: FIXTURE_TEXT.putBackTip, attrs: { 'data-bog-builtins': 'reset' }, onClick: () => resetBuiltins(engine) }] : []),
    ],
    note: BOG_APARTMENT_TEXT.layoutNote,
  };
}

// --- #1715: the built-in things of a Bog apartment (js/apartment-fixtures.js): the exit door, the light
// switch, the stock lanterns and (I601) the stock wall shelves, dragged in Decorate as furniture is. They are places kept with the room
// (`bogFixtures`), not items, so they have no Pick up, and nothing of yours moves for them but what stands on a shelf.

/** The built-in things to take hold of now, in world px (fixtureBoxes); none outside your Bog apartment. */
function builtinBoxes() {
  if (!scene || !decor || !inBogApartment()) return [];
  const layout = bogLayoutHere();
  return fixtureBoxes(bogStyleSpec(layout, decor.bogFixtures), { hiddenLights: bogHiddenLightPods(decor, layout), noSwitch: bogAllLightsHidden(decor, layout), noShelves: decor.bogHideShelves === true });
}

const builtinBox = (key) => builtinBoxes().find((b) => b.key === key) || null;

/** The built-in thing under a world point, or null (a shelf's thin plank by a little more). */
function builtinAt(p) {
  return builtinBoxes().find((b) => {
    const up = b.key.startsWith('shelf:') ? 10 : 4;
    return p.x >= b.x - 4 && p.x <= b.x + b.w + 4 && p.y >= b.y - up && p.y <= b.y + b.h + up;
  }) || null;
}

/** I601: what is set down on a built-in shelf goes with it (home-decor.js carryBogShelves moved the furniture): your stacks, and a thing like an Icon. */
function carryOnShelves(engine, moves) {
  if (!moves?.length) return;
  const x0 = roomX0();
  const y0 = roomY0();
  // Found first: one shelf may go where the other was.
  const on = (row) => moves.find(({ shelf }) => row.on == null && Math.abs(Number(row.y) - y0 - shelf.top) <= 2 && Number(row.x) - x0 >= shelf.left - 2 && Number(row.x) - x0 <= shelf.right + 2);
  const carry = (row, m) => {
    row.x += m.dx;
    row.y += m.dy;
  };
  const stacks = roomStackRows(engine).map((row) => [row, on(row)]).filter(([, m]) => m);
  const things = placedThings(engine).map((t) => [t, on(t.row)]).filter(([, m]) => m);
  for (const [row, m] of stacks) carry(row, m);
  if (stacks.length) engine.droppedItemsChanged?.();
  for (const [t, m] of things) {
    carry(t.row, m);
    t.moved(engine);
  }
}

/** The outline round the built-in thing selected, or a faint one under the cursor. */
function drawBuiltinSelection(engine, hoverKey = '') {
  if (scene?.builtinSel && !scene.builtinSel.destroyed) scene.builtinSel.destroy();
  if (!scene) return;
  scene.builtinSel = null;
  scene.builtinHover = hoverKey;
  const key = mode === 'decorate' && !drag ? (selected?.kind === 'builtin' ? selected.id : hoverKey) : '';
  const b = key ? builtinBox(key) : null;
  if (!b) return;
  const g = selectionOutline(engine.PIXI, b);
  g.zIndex = 96;
  g.eventMode = 'none';
  if (selected?.kind !== 'builtin') g.alpha = 0.5;
  engine.entityLayer.addChild(g);
  scene.builtinSel = g;
}

function hoverBuiltin(engine, p) {
  const key = (p && builtinAt(p)?.key) || '';
  if (scene && (scene.builtinHover || '') !== key) drawBuiltinSelection(engine, key);
}

/** The room drawn again with its built-in things as set, kept and saved. */
function builtinsChanged(engine) {
  engine.playSound?.('UI_TOGGLE', { volume: 0.45 });
  engine.save?.();
  // The scene drawn again lets the decorate camera go: the view stays where you were looking.
  const view = { x: decorCamX, y: decorPan, feet: engine.player?.y ?? 0 };
  renderBar(engine);
  publish(engine);
  return Promise.resolve(engine.refreshHomeScene?.()).then(() => {
    if (mode === 'decorate' && view.x != null) {
      decorCamX = view.x;
      decorPan = view.y == null ? null : view.y + view.feet - (engine.player?.y ?? 0);
      interiorCameraLook(engine, 0);
      engine.snapCamera?.();
    }
    drawBuiltinSelection(engine);
    syncFloating(engine, true);
    resnapMiniMap(engine, 'builtins');
  });
}

function builtinRefused(engine, res) {
  engine.playSound?.('CLICK_FAILURE', { volume: 0.4 });
  if (res.msg) engine.toast?.(res.msg, 2800);
  publish(engine);
  return res;
}

/** Decorate's Way out: Door or Ladder, for the layout shown. */
function setBogExitFor(engine, exit) {
  if (!inBogApartment()) return { ok: false, reason: 'not_bog' };
  const start = captureArrange(engine, 'furniture');
  const res = setBogExit(decor, bogLayoutHere(), exit);
  if (!res.ok) return res.reason === 'same' ? res : builtinRefused(engine, res);
  if (selected?.kind === 'builtin') selected = null;
  commitArrange(engine, start);
  engine.pushActivity?.(exit === 'ladder' ? FIXTURE_TEXT.choseLadder : FIXTURE_TEXT.choseDoor);
  return { ...res, drawn: builtinsChanged(engine) };
}

/** Built-in `key` let go with its middle at world (x, y); one undo entry. */
function moveBuiltin(engine, key, x, y, { undoKey = null } = {}) {
  if (!inBogApartment()) return { ok: false, reason: 'not_bog' };
  const start = captureArrange(engine, 'furniture');
  const res = moveBogFixture(decor, bogLayoutHere(), key, x, y);
  if (!res.ok) return builtinRefused(engine, res);
  carryOnShelves(engine, res.carry);
  if (!commitArrange(engine, start, { key: undoKey })) return { ok: false, reason: 'edge' };
  return { ...res, drawn: builtinsChanged(engine) };
}

/** Built-in `key` (all of them with none) back where the layout has it. */
function resetBuiltins(engine, key = null) {
  if (!inBogApartment()) return { ok: false, reason: 'not_bog' };
  const start = captureArrange(engine, 'furniture');
  const res = resetBogFixtures(decor, bogLayoutHere(), key);
  if (res.ok || res.changed) {
    carryOnShelves(engine, res.carry);
    commitArrange(engine, start);
    if (res.ok && !key) engine.toast?.(FIXTURE_TEXT.allBack, 2200);
    builtinsChanged(engine);
  }
  return res.ok ? res : builtinRefused(engine, res);
}

/** The arrows (and the pop's pad) move the selected built-in thing a little. */
function nudgeBuiltin(engine, dir, fast = false) {
  const b = selected?.kind === 'builtin' ? builtinBox(selected.id) : null;
  if (!b) return { ok: false, reason: 'none' };
  const step = fast ? 40 : 10;
  return moveBuiltin(engine, b.key, b.x + b.w / 2 + dir[0] * step, b.y + b.h / 2 + dir[1] * step, { undoKey: `nudge:b:${b.key}` });
}

/** The selected built-in thing's floating actions: its name, Put it back, and the nudge pad. */
function builtinPop(engine) {
  const key = selected?.kind === 'builtin' ? selected.id : '';
  if (!key || !builtinBox(key)) return null;
  const saved = decor.bogFixtures?.[bogLayoutHere()];
  const shelf = key.startsWith('shelf:');
  const moved = Boolean(key.startsWith('light:') ? saved?.lights?.[key.slice(6)] : shelf ? saved?.shelves?.[key.slice(6)] : saved?.[key]);
  const pad = typeof document === 'undefined' ? [] : [nudgePad(document, {
    vertical: key === 'switch' || shelf,
    labels: { pad: ARRANGE_TEXT.nudgePad, left: ARRANGE_TEXT.nudgeLeft, right: ARRANGE_TEXT.nudgeRight, up: ARRANGE_TEXT.nudgeUp, down: ARRANGE_TEXT.nudgeDown },
    // The room is drawn again for each: one press, one step.
    onNudge: (dir) => {
      nudgeBuiltin(engine, dir);
      return false;
    },
  })];
  return {
    key: `b:${key}:${moved}`,
    title: fixtureName(key),
    sub: shelf ? FIXTURE_TEXT.hintShelf : FIXTURE_TEXT.hint,
    actions: [{ label: FIXTURE_TEXT.putOneBack, title: moved ? FIXTURE_TEXT.putOneBackTip : FIXTURE_TEXT.putOneBackOff, disabled: !moved, attrs: { 'data-home-builtin': 'reset' }, onClick: () => resetBuiltins(engine, key) }],
    extra: pad,
  };
}

function clearBuiltinGhost() {
  if (scene?.builtinGhost && !scene.builtinGhost.destroyed) scene.builtinGhost.destroy({ children: true });
  if (scene) scene.builtinGhost = null;
}

/** A built-in thing dragged: it shows where it would land, red where it can't stay. */
function moveBuiltinDrag(engine, e = null) {
  if (e) lastClient = { x: e.clientX, y: e.clientY };
  if (!lastClient || !scene) return null;
  const at = worldPoint(engine, { clientX: lastClient.x, clientY: lastClient.y });
  const x = at.x + drag.dx;
  const y = at.y + drag.dy;
  if (scene.builtinGhost && drag.x === x && drag.y === y) return { x, y };
  Object.assign(drag, { x, y });
  const layout = bogLayoutHere();
  const res = moveBogFixture(decor, layout, drag.id, x, y, { dryRun: true });
  const spec = res.spec || bogStyleSpec(layout, decor.bogFixtures);
  const box = fixtureBoxes(spec).find((b) => b.key === drag.id);
  if (!scene.builtinGhost) {
    const { PIXI } = engine;
    const ghost = new PIXI.Container();
    ghost.zIndex = 97;
    ghost.eventMode = 'none';
    const picture = bogFixturePicture(engine, bogApartmentDeps(), spec, drag.id);
    picture.zIndex = 0; // the switch's own would sort it over the rings
    ghost.addChild(picture);
    ghost.rings = [0x8fe08a, 0xe05a4a].map((color) => {
      const ring = new PIXI.Graphics();
      ring.roundRect(-box.w / 2 - 5, -box.h / 2 - 5, box.w + 10, box.h + 10, 8).fill({ color, alpha: 0.18 }).stroke({ width: 2, color });
      return ghost.addChild(ring);
    });
    engine.entityLayer.addChild(ghost);
    scene.builtinGhost = ghost;
  }
  const ghost = scene.builtinGhost;
  ghost.x = res.spec ? box.x + box.w / 2 : x;
  ghost.y = res.spec ? box.y + box.h / 2 : y;
  ghost.rings[0].visible = res.ok;
  ghost.rings[1].visible = !res.ok;
  showWorldDropTip(res.ok ? '' : res.msg || '', true, lastClient.x, lastClient.y);
  engine.setData('homeDrag', `builtin:${drag.id}:${res.ok ? 'ok' : res.reason}`);
  return { x, y };
}

function endBuiltinDrag(engine, e, cancelled) {
  const was = drag;
  const at = cancelled || !e || !overCanvas(e) ? null : moveBuiltinDrag(engine, e);
  drag = null;
  lastClient = null;
  edgeSince = 0;
  showWorldDropTip('');
  clearBuiltinGhost();
  engine.setData('homeDrag', '');
  const res = at && was ? moveBuiltin(engine, was.id, at.x, at.y) : null;
  if (!res?.ok) {
    drawBuiltinSelection(engine);
    syncFloating(engine, true);
  }
  return res;
}

/** Tier 3 Testers' Lab: house cross-section interior frame picker (Groddle, Andra Cavern, Firebog Boghouse). */
function frameTray(engine) {
  const current = decor?.frameStyle || 'groddle';
  const labTier = testerLabUnlockedTier(engine);
  const tiles = TESTER_LAB_FRAME_STYLES.map((f) => ({
    kind: 'swatch',
    swatch: f.preview,
    label: f.name,
    on: current === f.id,
    title: f.desc,
    attrs: { 'data-frame-style': f.id },
    onActivate: () => {
      const res = setHomeFrameStyle(decor, f.id, { labTier });
      if (!res.ok) {
        if (res.msg) engine.toast?.(res.msg, 2600);
        return;
      }
      engine.playSound?.('UI_TOGGLE', { volume: 0.45 });
      engine.pushActivity?.(`You changed your interior frame to ${f.name}.`);
      scene?.background?.redraw?.(null, { drawn: () => resnapMiniMap(engine, 'frame') });
      renderBar(engine);
      publish(engine);
      engine.save?.();
    },
  }));
  return {
    stripLabel: 'Interior frames',
    stripKey: 'frame',
    groups: [{ heading: 'Cross-Section Frames (Lab Tier 3)', tiles }],
    filters: [],
    filter: 'all',
    filtersLabel: 'Interior frames',
    note: 'Pick an unreleased cross-section frame style for this house room (Groddle, Andra Cavern, or Firebog Boghouse).',
  };
}

/** The furniture bag: every piece you can place (storage, then the pack), its filter row and counts. */
function furnitureTray(engine) {
  // #782: a Tower floor's tray leaves the House Radio out (it plays in the house, and #995 your apartment and
  // your treehouse), and so does a place where one stands already (#995: one each). Your apartment and your
  // treehouse: no Door (it builds a house floor).
  const list = listPlaceable(decor, engine.inv).filter((row) => !(row.classTsid === HOUSE_RADIO_CLASS && houseRadioRefusalHere()) && !((inApartment() || inTreehouse()) && row.classTsid === DOOR_CLASS));
  const filters = trayFilters(list);
  if (!filters.some((f) => f.id === trayFilter)) trayFilter = 'all';
  const rows = filterTiles(list, trayFilter);
  return {
    stripLabel: 'Furniture',
    stripKey: `furniture:${trayFilter}`,
    filters: list.length ? filters : [],
    filter: trayFilter,
    onFilter: (id) => {
      trayFilter = id;
      renderBar(engine);
    },
    empty: list.length ? '' : BUILDER_TEXT.emptyFurniture,
    note: placing?.kind === 'furniture'
      ? (trayYard === 'full' ? YARD_PIECE_TEXT.yardFull
        : trayYard ? 'Out in the yard: the greyed pieces stay indoors.'
          : placing.moveId ? 'Click where it goes, or drop it on the tray to put it away. Esc cancels.' : 'Click in the room to place it. Esc cancels.')
      : '',
    tiles: rows.map((row) => {
      const on = placing?.kind === 'furniture' && !placing.moveId && placing.classTsid === row.classTsid && (placing.style ?? null) === (row.style ?? null);
      const where = `${row.stored ? `${row.stored} in storage` : ''}${row.stored && row.packed ? ', ' : ''}${row.packed ? `${row.packed} in pack` : ''}`;
      // #1189 (R85): while a carried piece is over the yard, what can't go out there is greyed with the reason.
      const yardOff = trayYardReason(row);
      return {
        off: Boolean(yardOff),
        reason: yardOff,
        offKind: yardOff === YARD_PIECE_TEXT.staysIndoors ? 'indoor' : yardOff ? 'full' : '',
        // G358: an upgraded piece in storage shows its own art.
        // lights1212: the Glitchmas Tree keepsake's icon is its own (made/glitchmas), not in icons/.
        img: row.upgradeId ? pieceArt(row.classTsid, row.upgradeId).path : row.classTsid === KEEPSAKE_CLASS ? KEEPSAKE_ICON : `assets/sprites/icons/${row.classTsid}.webp`,
        label: row.label,
        count: row.total,
        on,
        // A trophy has no pack slot to look for (js/home-trophies.js), so it does not say "in pack".
        title: yardOff ? `${row.label}: ${yardOff}` : `${row.label}${isTrophyDecor(row.classTsid) ? '' : ` (${where})`}. Drag it into the room, or click it and then click the room.`,
        ariaLabel: `${row.label}, ${row.total}`,
        describedBy: 'homes-keys-help',
        attrs: { 'data-furniture': row.classTsid, 'data-furniture-style': row.style ?? false },
        onActivate: ({ keyboard }) => {
          if (on) return cancelCarry(engine);
          beginPlacing(engine, row.classTsid, null, row.style);
          if (keyboard) carryWithKeys(engine);
        },
        onDragStart: (e) => startTrayDrag(engine, e, () => beginPlacing(engine, row.classTsid, null, row.style)),
        onDragMove: (e) => moveDrag(engine, e),
        onDragEnd: (e, how) => endDrag(engine, e, how),
      };
    }),
  };
}

/** #1189: why a tray row can't go out to the yard while a carried piece is over it, or '' (none, or not over the yard). */
function trayYardReason(row) {
  if (!trayYard) return '';
  if (!goesOutdoors(row.classTsid, row.upgradeId || '')) return YARD_PIECE_TEXT.staysIndoors;
  return trayYard === 'full' ? YARD_PIECE_TEXT.yardFull : '';
}

/** #1189: set the tray's yard state (redrawn only when it changes, so a drag doesn't redraw it every move). */
function setTrayYard(engine, next) {
  if (trayYard === next) return;
  trayYard = next;
  engine.setData?.('homeTrayYard', next);
  if (mode === 'decorate') renderBar(engine);
}

/** What the swatch strip says while a swatch is picked: a phone taps twice (tapStamp), a mouse clicks once. */
function stampNote(name) {
  let touch = false;
  try { touch = Boolean(globalThis.matchMedia?.('(hover: none)').matches); } catch { /* no media queries */ }
  return touch
    ? `Tap the room to see ${name} there, then tap the same spot again to apply it. It stays picked until you choose another. Esc cancels.`
    : `Click the room to apply ${name}. It stays picked until you choose another. Esc cancels.`;
}

/** The Walls / Floors / Ceilings tabs (SwatchBagUI): pick one, then click the room. */
function swatchTray(engine, kind) {
  const current = decor[kind];
  const mixed = kind === 'wall' && decor.walls?.some((row) => row !== decor.wall);
  const now = mixed ? 'a mix of wallpapers' : textureConfig(kind, current)?.name || current;
  const how = kind === 'wall'
    ? 'Pick a swatch, then click a wall: the middle of a segment papers just that segment, anywhere else papers the whole room.'
    : `Pick a swatch, then click the ${kind}.`;
  // Ticket 53: the categories are the original's filter buttons under the strip (SwatchBagUI), in
  // plain horizontal words; All keeps each category's name before its swatches, read across too.
  const labTier = testerLabUnlockedTier(engine);
  const all = listTextures(kind, { place: decor.place, includeLab: labTier >= 1, labTier });
  const filters = swatchFilters(all);
  let filter = swatchFilter[kind] || 'all';
  if (!filters.some((f) => f.id === filter)) filter = 'all';
  swatchFilter[kind] = filter;
  const groups = [];
  for (const row of filterSwatches(all, filter)) {
    const heading = filter === 'all' ? textureCategory(row) : '';
    if (!groups.length || groups[groups.length - 1].heading !== heading) groups.push({ heading, tiles: [] });
    const armed = stamping?.kind === kind && stamping.key === row.key;
    const name = row.name;
    groups[groups.length - 1].tiles.push({
      kind: 'swatch',
      swatch: swatchUrl(kind, row.key),
      label: name,
      on: armed || (!stamping && row.key === current && !mixed),
      title: row.costCredits ? `${name} (${row.costCredits} credits in the original)` : name,
      attrs: { 'data-swatch': `${kind}:${row.key}` },
      onActivate: () => (armed ? (stopStamping(engine), renderBar(engine)) : beginStamping(engine, kind, row.key)),
    });
  }
  const bog = inBogApartment();
  const bogHow = bog && bogPaintScope === 'room'
    ? (kind === 'wall' ? 'Pick a swatch, then click a wall in one pod: only that room changes.' : `Pick a swatch, then click the ${kind} in one pod: only that room changes.`)
    : how;
  return {
    stripLabel: `${kind[0].toUpperCase()}${kind.slice(1)} swatches`,
    stripKey: `swatch:${kind}:${filter}`,
    groups,
    filters,
    filter,
    filtersLabel: `Show ${kind} swatches`,
    onFilter: (id) => {
      swatchFilter[kind] = id;
      renderBar(engine);
    },
    // I571 (Austin 2026-12-19, Explainer dec-19-afternoon-check call 8): a Bog apartment's pods, one at a time or all.
    ...(bog ? {
      trayActionsLabel: BOG_APARTMENT_TEXT.paintScope,
      trayActions: [
        { label: BOG_APARTMENT_TEXT.paintAll, pressed: bogPaintScope === 'all', attrs: { 'data-bog-paint-scope': 'all' }, onClick: () => setBogPaintScope(engine, 'all') },
        { label: BOG_APARTMENT_TEXT.paintRoom, pressed: bogPaintScope === 'room', attrs: { 'data-bog-paint-scope': 'room' }, onClick: () => setBogPaintScope(engine, 'room') },
      ],
    } : {}),
    note: stamping ? stampNote(textureConfig(stamping.kind, stamping.key)?.name) : `Now: ${now}. ${bogHow} Swatches are free to apply.`,
  };
}

/** I571: Decorate's "Whole apartment" / "This room" in a Bog apartment's swatch tabs. */
function setBogPaintScope(engine, scope) {
  const next = scope === 'room' ? 'room' : 'all';
  if (bogPaintScope === next) return;
  bogPaintScope = next;
  stampHover = null;
  drawStampMarks(engine);
  redrawPreview(engine);
  engine.setData?.('homeBogPaintScope', next);
  renderBar(engine);
}

/** The selected piece's actions, floating by it (the old panel's selection card). */
function furniturePop(engine) {
  if (selected?.kind !== 'furniture' || placing) return null;
  const item = placedItem(decor, selected.id);
  if (!item) return null;
  // Nudgery III: several pieces picked share one set of actions.
  const group = pickedNow();
  if (group.length) return groupPop(engine, group);
  const def = furnitureDef(item.classTsid);
  const actions = [
    { label: 'Move', attrs: { 'data-home-action': 'move' }, onClick: () => { beginMove(engine, item.id); carryWithKeys(engine, item); } },
    ...upgradeButtons(engine, item),
    ...switchButtons(engine, item),
    ...lightButtons(engine, item),
    ...yardButtons(engine, item),
    { label: 'Flip', disabled: !canFlipPiece(item), attrs: { 'data-home-action': 'flip' }, onClick: () => runFurnitureAction(engine, 'flip') },
    ...screenAngleButtons(engine, item),
    ...snapOrientationButtons(engine, item),
    ...tiltButtons(engine, item),
    { label: 'In front', title: 'Draw it in front of the pieces it overlaps', attrs: { 'data-home-action': 'forward' }, onClick: () => runFurnitureAction(engine, 'forward') },
    { label: 'Behind', title: 'Draw it behind the pieces it overlaps', attrs: { 'data-home-action': 'back' }, onClick: () => runFurnitureAction(engine, 'back') },
    ...(canForegroundFurniture(item) ? [{
      label: item.fg ? 'Foreground: On' : 'Foreground: Off',
      pressed: Boolean(item.fg),
      title: 'Draw this piece in front of avatars as you walk behind it',
      attrs: { 'data-home-action': 'foreground', 'data-home-fg': item.fg ? 'on' : 'off' },
      onClick: () => runFurnitureAction(engine, 'foreground'),
    }] : []),
    { label: 'Pick up', attrs: { 'data-home-action': 'pickup' }, onClick: () => runFurnitureAction(engine, 'pickup') },
  ];
  const extra = [];
  let key = `f:${item.id}:${item.upgradeId || ''}:${item.facingRight}:${cleanScreenAngle(item.angle)}:${item.classTsid === SNAP_FRAME_CLASS ? frameOrientation(item) : ''}:${pieceLightLevel(item)}:${hasUnderLight(item) ? 1 : 0}:${fireplaceLit(item) ? 1 : 0}:${steward(engine) ? Number(item.tilt) || 0 : ''}:${item.fg ? 1 : 0}`;
  if (item.classTsid === 'bag_furniture_sdb') {
    if (item.display) {
      actions.push({ label: `Take out ${item.display.count}`, attrs: { 'data-home-action': 'withdraw' }, onClick: () => runFurnitureAction(engine, 'withdraw') });
      actions.push({ label: `Set down ${item.display.count}`, title: 'Set them on the floor beside the box', attrs: { 'data-home-action': 'floor' }, onClick: () => runFurnitureAction(engine, 'floor') });
    }
    const choices = displayableItems(engine);
    if (choices.length) {
      // DECOPOLISH (Austin 2026-11-02: "Can we change the select dropdown to pretty looking
      // autocomplete UIs?"): the native select stays as the value (Display reads it), behind the
      // game's own type-to-filter list with each item's icon and count (js/combobox.js).
      const select = el('select', { 'aria-label': 'Item to display', 'data-home-display': '1' }, choices.map((row) => el('option', { value: row.classTsid, text: row.label, 'data-count': String(row.count), 'data-icon': row.icon || null })));
      const field = el('div', { class: 'hb-display-pick' }, [select]);
      const combo = createCombobox(select, { label: 'Item to display', placeholder: 'Find something to show…', className: 'combo-pick', minListWidth: 230 });
      combo.input.setAttribute('data-home-display-input', '1');
      extra.push(field, el('button', {
        type: 'button',
        class: 'hb-bt primary',
        'data-home-action': 'deposit',
        text: 'Display',
        onclick: () => runFurnitureAction(engine, 'deposit', select.value),
      }));
    }
    key += `:${item.display?.classTsid || ''}:${item.display?.count || 0}:${choices.map((r) => `${r.classTsid}${r.count}`).join()}`;
  }
  // ARRANGE: where it stands and how high it sits (everyone), and on touch the nudge pad (Nudgery II).
  key += `:${fineTouch(engine) ? 1 : 0}`;
  extra.push(...arrangePopParts(engine, { vertical: def.slot === 'wall' }));
  // #1539: a Light Switch says what it works; while wiring, how to wire.
  if (isLightSwitch(item)) {
    const n = wiredLights(item, decor.placed).length;
    // #1572: and its Bog pod's stock lanterns.
    const builtIn = switchBuiltIn(item, decor.placed);
    const works = switchWorks(item, decor.placed, builtIn);
    key += `:p${switchPlateOf(item).id}${item.side || ''}:w${wiring?.id === item.id ? 1 : 0}:${n}:${works}:${switchIsOn(item, decor.placed, builtIn) ? 1 : 0}`;
    const sub = wiring?.id === item.id ? LIGHT_SWITCH_TEXT.wiring(n) : works ? LIGHT_SWITCH_TEXT.pressTip(works) : LIGHT_SWITCH_TEXT.unwired;
    return { key, title: pieceLabel(item, def.label), sub, actions, extra };
  }
  // #1777: something stands behind it where it was clicked.
  const behind = behindHint();
  return { key: `${key}:${behind ? 1 : 0}`, title: pieceLabel(item, def.label), sub: [def.desc, behind].filter(Boolean).join(' '), actions, extra };
}

// ---------------------------------------------------------------------------
// Furniture upgrades (G358, js/furniture-upgrades.js)
// ---------------------------------------------------------------------------

/** #1380 (I507): diagonal Angle button right beside Flip for placed room divider screens. */
function screenAngleButtons(engine, item) {
  if (!isRoomDividerScreen(item?.classTsid, item?.upgradeId)) return [];
  const angle = cleanScreenAngle(item.angle);
  const label = screenAngleLabel(angle);
  return [{
    label: `Angle: ${label}`,
    title: 'Angle this room divider screen diagonally (Flat, Angled Left, Angled Right)',
    attrs: { 'data-home-action': 'angle', 'data-screen-angle': String(angle) },
    onClick: () => runFurnitureAction(engine, 'angle'),
  }];
}

/** I510: Landscape / Portrait toggle button right beside Flip for placed Snap Photo Frames. */
function snapOrientationButtons(engine, item) {
  if (item?.classTsid !== SNAP_FRAME_CLASS) return [];
  const cur = frameOrientation(item);
  const isPortrait = cur === 'portrait';
  return [{
    label: isPortrait ? SNAP_FRAME_TEXT.orientationLandscape : SNAP_FRAME_TEXT.orientationPortrait,
    title: isPortrait ? SNAP_FRAME_TEXT.orientationToLandscapeTip : SNAP_FRAME_TEXT.orientationToPortraitTip,
    attrs: { 'data-home-action': 'orientation', 'data-frame-orientation': cur },
    onClick: () => runFurnitureAction(engine, 'orientation'),
  }];
}

/** #1152 / #1356: Turn On/Off, Brightness (dimmer picker), Fireplace toggle, and under-shelf switch for Decorate's piece card. */
function lightButtons(engine, item) {
  return pieceLightRows(engine, item).map((row) => ({
    label: row.label,
    title: row.tip,
    attrs: {
      'data-home-action': row.id === LIGHT_VERB ? 'light' : row.id === LIGHT_TOGGLE_VERB ? 'light-toggle' : row.id === FIRE_VERB ? 'fire' : 'under-light',
    },
    onClick: (e) => (row.id === LIGHT_VERB
      ? openLightPicker(engine, item.id, { anchor: e?.currentTarget || null, keys: e?.detail === 0 })
      : row.id === LIGHT_TOGGLE_VERB ? toggleLightFor(engine, item.id)
        : row.id === FIRE_VERB ? toggleFireFor(engine, item.id) : toggleUnderLightFor(engine, item.id)),
  }));
}

/** #1189: Carry out to the yard / Bring inside in Decorate's piece actions (a tap on a phone), greyed with the reason when the yard is full. */
function yardButtons(engine, item) {
  return pieceYardRows(engine, item).map((row) => ({
    label: row.label,
    title: row.disabled ? row.reason : row.tip,
    disabled: Boolean(row.disabled),
    attrs: { 'data-home-action': isYardPiece(item) ? 'bring-in' : 'carry-out', 'data-reason': row.reason || false },
    onClick: () => carryYardPiece(engine, item.id, !isYardPiece(item)),
  }));
}

/** verbs.upgrade / verbs.change_style on a placed piece: opens the style picker. */
function upgradeButtons(engine, item) {
  if (isYardPiece(item) && !canStyleOutdoors(item)) return [];
  const verb = upgradeVerb(item);
  if (!verb) return [];
  const sale = houseFloorHere() === 0 || (inTower() && !scene?.construction) ? engine.query?.('furnitureSaleLock', decor, item.id, engine) : null;
  const held = crestLock(item);
  const locked = held || (typeof sale === 'string' && sale);
  return [el('button', {
    type: 'button',
    class: 'hb-bt',
    'data-home-action': verb.id,
    text: verb.label,
    title: held || (locked ? UPGRADE_TEXT.forSale : verb.tooltip),
    disabled: Boolean(locked),
    onclick: () => openUpgradeFor(engine, item.id),
  })];
}

function openUpgradeFor(engine, id) {
  const item = placedItem(decor, id);
  if (!item || !hasUpgrades(item.classTsid)) return false;
  if (crestLock(item)) {
    engine.toast?.(crestLock(item));
    return false;
  }
  // #1189 / #1334: pieces in the yard may switch between their outdoor-ready styles; single-style ones must be brought inside.
  const out = isYardPiece(item);
  if (out && !canStyleOutdoors(item)) {
    engine.toast?.(YARD_PIECE_TEXT.styleOutside);
    return false;
  }
  const def = furnitureDef(item.classTsid);
  const labTier = testerLabUnlockedTier(engine);
  const filter = out ? (row) => outdoorStyle(item.classTsid, row.id === '0' ? '' : row.id) : null;
  const ok = openUpgradePicker({
    piece: item,
    baseLabel: def.label,
    baseArt: def.art.path,
    includeHidden: labTier >= 1,
    labTier,
    filter,
    // FURNSELL: paid styles are bought with currants; the picker reads the purse.
    currants: () => Number(engine.pc?.currants) || 0,
    onPreview: (upgradeId) => {
      upgradePreview = upgradeId == null ? null : { id: item.id, upgradeId: upgradeId === '0' ? '' : upgradeId };
      renderFurniture(engine);
    },
    onSave: (upgradeId) => saveFurnitureUpgrade(engine, item.id, upgradeId),
    onClose: () => {
      upgradePreview = null;
      renderFurniture(engine);
    },
    // Ticket 52: the in-place column beside the piece (FurnUpgradeDialog.as _loc_mode).
    anchor: () => pieceClientRect(engine, item.id),
    area: () => upgradeArea(),
  });
  if (ok) frameUpgradePiece(engine, item.id);
  publish(engine);
  return ok;
}

/** Ticket 52: the room's free client rect for the style column, clear of a left sheet and the drawer. */
function upgradeArea() {
  const r = ui?.builder?.roomRect?.();
  if (!r) return null;
  const root = typeof document !== 'undefined' ? document.getElementById('game-root') : null;
  const cs = root && globalThis.getComputedStyle ? globalThis.getComputedStyle(root) : null;
  const inset = (name) => parseFloat(cs?.getPropertyValue?.(name)) || 0;
  return { left: r.left + inset('--inset-l'), right: r.right - inset('--inset-r'), top: r.top, bottom: r.bottom };
}

/** Ticket 52: a placed piece's rect on screen (client px), the style it previews included. */
function pieceClientRect(engine, id) {
  const item = placedItem(decor, id);
  if (!item) return null;
  const b = furnitureBounds(item);
  const a = clientPoint(engine, b.x + roomX0(), b.y);
  const z = clientPoint(engine, b.x + b.w + roomX0(), b.y + b.h);
  return a && z ? { left: a.x, top: a.y, right: z.x, bottom: z.y } : null;
}

/**
 * Ticket 52: FurnUpgradeDialog.as 388-409 centres the camera on the piece (in decorate mode,
 * camera_control_pt) so the piece and the column beside it are both in view: the decorate
 * camera slides until the piece, the gap and the column sit centred in the room's free width.
 * Outside Decoration Mode the same (401-408, setCameraCenter on the piece): interiorCameraLook
 * holds it there while the picker is open.
 */
function frameUpgradePiece(engine, id) {
  if (scene?.room !== 'interior') return false;
  const piece = pieceClientRect(engine, id);
  const area = upgradeArea();
  const item = placedItem(decor, id);
  if (!piece || !area || !item) return false;
  const one = clientPoint(engine, 0, 0);
  const hundred = clientPoint(engine, 100, 0);
  const perPx = one && hundred && hundred.x !== one.x ? 100 / (hundred.x - one.x) : 0;
  if (!perPx) return false;
  const pair = (piece.right - piece.left) + DOCK_GAP + DOCK_W;
  const want = area.left + (area.right - area.left - pair) / 2;
  const dx = (piece.left - want) * perPx;
  const span = panSpan();
  decorCamX = clampRoomX((decorCamX ?? engine.player?.x ?? 0) + dx, { left: span.left, right: span.right, view: engine.camera?.w || 960 });
  return true;
}

/**
 * furniture_upgrade_purchase_do: applyUpgrade, the "upgraded" counter, redraw.
 * A paid style (lane FURNSELL) takes its price from the purse first; in
 * multiplayer the save write carries the lower purse, a loss the ledger always
 * accepts (site LedgerMath::reconcile), so no signed spend is needed for a
 * cosmetic the player keeps.
 */
function saveFurnitureUpgrade(engine, id, upgradeId) {
  const item = placedItem(decor, id);
  if (!item) return null;
  const purse = Number(engine.pc?.currants) || 0;
  const labTier = testerLabUnlockedTier(engine);
  const out = isYardPiece(item);
  const filter = out ? (row) => outdoorStyle(item.classTsid, row.id === '0' ? '' : row.id) : null;
  const result = applyUpgrade(item, upgradeId, {
    baseLabel: furnitureDef(item.classTsid).label,
    currants: purse,
    includeHidden: labTier >= 1,
    labTier,
    filter,
  });
  upgradePreview = null;
  if (!result.ok) {
    engine.toast(result.msg);
    renderFurniture(engine);
    return result;
  }
  // #1334: explicitly picking an outdoor style replaces any remembered indoor fallback.
  if (out) delete item.indoorStyle;
  // #1380: if a room decoration is restyled away from a room divider screen, reset any diagonal angle.
  if (item.angle && !isRoomDividerScreen(item.classTsid, item.upgradeId)) delete item.angle;
  if (result.cost > 0) {
    engine.pc.currants = Math.max(0, purse - result.cost);
    noteCurrants(engine.pc, -result.cost, 'home', { l: 'New furniture looks' });
    engine.playSound?.('PURCHASE_ITEM', { volume: 0.55 });
    engine.pushActivity?.(`You paid ${currantsText(result.cost)} for the ${result.name}.`);
    engine.updateHud?.();
    furnupSpent += result.cost;
  }
  // applyUpgrade: achievements_increment("upgraded", class_id, 1).
  engine.achievement?.(result.counter, 1);
  makeItYours(engine, 'styled');
  furnupLast = `${item.classTsid}:${item.upgradeId || 0}`;
  // #913: a new style stands where the old one stood: the corner map snaps it (once its art is in).
  resnapMiniMap(engine, 'upgrade');
  // Tabletop decor follows the new top (the source nudges what stood on the old plats); yard pieces stay outdoors on the yard ground.
  const yard = out ? furnitureYard() : null;
  moveFurniture(decor, item.id, yard ? { x: item.x, y: yard.y, yard } : { x: item.x, y: item.y, plat: item.plat });
  // I450: what stands on it goes to the new style's top, which may be higher, lower or narrower.
  reseatRiders(decor, item.id, { all: true });
  engine.playSound?.('ITEM_DROP', { volume: 0.4 });
  renderFurniture(engine);
  renderBar(engine);
  engine.save();
  return result;
}

/**
 * construction_tool.js onMakingComplete 334-381 (Bonus Furniture Upgrade I-III):
 * after a Construction Tool unit, 5% of the time the piece just made becomes a
 * random style worth 25 credits or less. The source found it in the furniture
 * bag (bag.js 104-105 sends every furniture stack there); the remake's made
 * furniture lands in the pack, so the upgraded piece moves into furniture
 * storage, which needs a house. QA: &furnuproll=0 makes every roll hit.
 */
function bonusFurnitureUpgrade(engine, recipeKey) {
  const recipe = RECIPE_CATALOG[recipeKey];
  if (recipe?.tool !== 'construction_tool') return null;
  const classTsid = recipe.outputs?.[0]?.classTsid;
  if (!classTsid || !hasUpgrades(classTsid) || !furnitureDef(classTsid)) return null;
  const forced = engine.param?.('furnuproll');
  const rand = forced != null && forced !== '' && Number.isFinite(Number(forced)) ? () => Number(forced) : Math.random;
  const roll = rollBonusUpgrade({ recipe, owned: engine.pc?.imaginationUpgrades || [], rand, classTsid });
  if (!roll || !engine.homeOwned?.() || !(Number(engine.inv?.[classTsid]) > 0)) return null;
  // #950: the piece was made into the pack; it is discovered (paid, collected) before it moves on.
  engine.query?.('discoverItem', classTsid, engine);
  engine.inv[classTsid] -= 1;
  houseDecor.storage[classTsid] = (houseDecor.storage[classTsid] || 0) + 1;
  houseDecor.styles ||= {};
  const piece = { classTsid };
  applyBonusUpgrade(piece, roll.id);
  (houseDecor.styles[classTsid] ||= []).push({ upgradeId: piece.upgradeId, upgradeHistory: piece.upgradeHistory });
  engine.achievement?.(`upgraded:${classTsid}`, 1);
  engine.pushActivity(bonusUpgradeLine(roll.name));
  furnupLast = `bonus:${classTsid}:${roll.id}`;
  engine.refreshPack?.();
  if (scene && mode === 'decorate') renderBar(engine);
  publish(engine);
  engine.save();
  return roll;
}

/**
 * QA (with homedemo=decorate): &furnupautoplay=pick (open the Chair's picker and
 * choose its first free style), =apply (also save it, pick the Chair up and set
 * it down again), =locked (choose a paid style: the save stays off),
 * =card (own the three cards and run a Construction Tool Chair through the
 * bonus roll; add &furnuproll=0), =craft (card I, Furnituremaking I, a
 * Construction Tool and a Chair's inputs, for a real craft in the Make panel),
 * =casecraft (#960: a Trophy Case's makings, three trophies, 30,000 currants and the Ok case with two
 * trophies on the wall; the Make panel, Change Style and the case's Open window are driven by hand),
 * =buy (FURNSELL: choose the Chair's cheapest paid style and buy it; add
 * &furnupcurrants=N to set the purse first), =short (the same with 10
 * currants: the button stays off with "You need more currants").
 */
function runFurnUpAutoplay(engine, how) {
  // Report #669 QA: &furnupclass=<class> runs pick / locked on that class's piece instead of the
  // Chair (one is set down from storage when the room has none), &furnupstyle=<id> chooses that style.
  const qaClass = String(engine.param?.('furnupclass') || '').replace(/[^a-z0-9_]/g, '');
  const target = qaClass && hasUpgrades(qaClass) ? qaClass : 'furniture_chair';
  const chair = () => decor.placed.find((row) => row.classTsid === target);
  const say = (label) => engine.setData('homeAutoplay', label);
  setTimeout(() => {
    if (how === 'craft') {
      // A real craft through the Make panel (the QA drives it): the cards, Furnituremaking I, a
      // Construction Tool and one Chair's inputs (catalog_recipes.js 252).
      const ups = (engine.pc.imaginationUpgrades ||= []);
      if (!ups.includes('furnituremaking_bonus_upgrade_1')) ups.push('furnituremaking_bonus_upgrade_1');
      engine.grantSkill?.('furnituremaking_1');
      for (const [cls, n] of [['construction_tool', 1], ['wood_post', 1], ['board', 4], ['snail', 4]]) engine.inv[cls] = Math.max(n, Number(engine.inv[cls]) || 0);
      topUpMetabolic(engine.pc, 'energy', 95);
      engine.refreshPack?.();
      engine.updateHud?.();
      say('craft:ready');
      return;
    }
    if (how === 'casecraft') {
      // #960 QA: a Trophy Case's makings (Engineering I, Furnituremaking II, a Construction Tool and one
      // case's inputs: js/trophy-case-styles.js TROPHY_CASE_RECIPE), three trophies in storage, currants
      // for a paid style, and the claim's Ok Trophy Case on the wall with two trophies on show.
      engine.grantSkill?.('engineering_1');
      engine.grantSkill?.('furnituremaking_1');
      engine.grantSkill?.('furnituremaking_2');
      for (const [cls, n] of [['construction_tool', 1], ['metal_post', 1], ['metal_rod', 2], ['board', 8], ['snail', 12]]) engine.inv[cls] = Math.max(n, Number(engine.inv[cls]) || 0);
      // The recipe takes 165 energy: topped up past the tank, as the other QA kits do (G965: only the
      // Energy Tank cards write the tank).
      topUpMetabolic(engine.pc, 'energy', 300, { overTank: true });
      engine.pc.currants = Math.max(Number(engine.pc.currants) || 0, 30000);
      for (const cls of ['trophy_fruit', 'trophy_gem', 'trophy_spice']) decor.storage[cls] = Math.max(1, Number(decor.storage[cls]) || 0);
      if (!decor.placed.some((row) => row.classTsid === 'bag_trophycase_ok')) {
        decor.storage.bag_trophycase_ok = (Number(decor.storage.bag_trophycase_ok) || 0) + 1;
        const res = placeFurniture(decor, engine.inv, 'bag_trophycase_ok', { x: 520 }, { from: 'storage' });
        if (res.ok) {
          res.item.trophies = ['trophy_fruit', 'trophy_gem', null, null, null];
          decor.storage.trophy_fruit -= 1;
          decor.storage.trophy_gem -= 1;
        }
      }
      engine.refreshPack?.();
      engine.updateHud?.();
      renderFurniture(engine);
      setTimeout(() => engine.refreshHomeScene?.(), 0);
      engine.save();
      say('casecraft:ready');
      return;
    }
    if (how === 'card') {
      const ups = (engine.pc.imaginationUpgrades ||= []);
      for (const id of ['furnituremaking_bonus_upgrade_1', 'furnituremaking_bonus_upgrade_2', 'furnituremaking_bonus_upgrade_3']) if (!ups.includes(id)) ups.push(id);
      engine.inv.furniture_chair = (Number(engine.inv.furniture_chair) || 0) + 1;
      const roll = bonusFurnitureUpgrade(engine, 'furniture_chair');
      say(roll ? `card:${roll.id}` : 'card:none');
      const row = listPlaceable(decor, engine.inv).find((r) => r.upgradeId);
      if (row) {
        beginPlacing(engine, row.classTsid, null, row.style);
        const r = placeAtPointer(engine, { x: 640, y: GROUND_Y });
        if (r?.item) selected = { kind: 'furniture', id: r.item.id };
        renderFurniture(engine);
        renderBar(engine);
        say(`card:placed:${r?.item?.upgradeId || ''}`);
      }
      return;
    }
    if (target !== 'furniture_chair' && !chair()) {
      decor.storage[target] = (Number(decor.storage[target]) || 0) + 1;
      placeFurniture(decor, engine.inv, target, { x: 640 }, { from: 'storage' });
      renderFurniture(engine);
    }
    const item = chair();
    if (!item) return say('furnup:no-chair');
    const purseParam = engine.param?.('furnupcurrants');
    if (how === 'short') engine.pc.currants = 10;
    else if (how === 'buy' && purseParam != null && purseParam !== '' && Number.isFinite(Number(purseParam))) engine.pc.currants = Math.max(0, Math.floor(Number(purseParam)));
    engine.updateHud?.();
    selected = { kind: 'furniture', id: item.id };
    renderFurniture(engine);
    renderBar(engine);
    openUpgradeFor(engine, item.id);
    const paidPick = how === 'locked' || how === 'buy' || how === 'short';
    const option = upgradePickerOpen() && (paidPick
      ? document.querySelector('.furn-upgrade .fu-tile.paid')
      : [...document.querySelectorAll('.furn-upgrade .fu-tile')].find((b) => !b.classList.contains('paid') && !b.classList.contains('on')));
    const qaStyle = String(engine.param?.('furnupstyle') || '').replace(/[^0-9]/g, '');
    if (qaStyle && document.querySelector(`.furn-upgrade .fu-tile[data-upgrade="${qaStyle}"]`)) chooseUpgrade(qaStyle);
    else if (option) chooseUpgrade(option.getAttribute('data-upgrade'));
    publish(engine);
    // G971: "chosen" only when a tile was there to choose.
    say(option ? `furnup:${how}:chosen` : `no-option:furnup:${how}`);
    if (how === 'buy' || how === 'short') {
      setTimeout(() => {
        const before = Number(engine.pc.currants) || 0;
        const saved = saveUpgrade();
        const after = chair();
        publish(engine);
        say(`furnup:${how}:${saved ? 'saved' : 'refused'}:${after?.upgradeId || ''}:${before}:${Number(engine.pc.currants) || 0}`);
      }, 1200);
      return;
    }
    if (how !== 'apply') return;
    setTimeout(() => {
      saveUpgrade();
      const upgraded = chair();
      say(`furnup:apply:saved:${upgraded?.upgradeId || ''}`);
      setTimeout(() => {
        selected = { kind: 'furniture', id: upgraded.id };
        runFurnitureAction(engine, 'pickup');
        const row = listPlaceable(decor, engine.inv).find((r) => r.classTsid === 'furniture_chair' && r.upgradeId);
        if (row) {
          beginPlacing(engine, 'furniture_chair', null, row.style);
          const r = placeAtPointer(engine, { x: 300, y: GROUND_Y });
          say(`furnup:apply:replaced:${r?.item?.upgradeId || ''}`);
        }
        publish(engine);
      }, 900);
    }, 1200);
  }, 1200);
}

function displayableItems(engine) {
  const box = selected ? placedItem(decor, selected.id) : null;
  return Object.entries(engine.inv)
    .filter(([cls, n]) => n > 0 && ITEM_CATALOG[cls] && !displayRefusal(box, cls, displayMeta(cls, engine)))
    .map(([cls, n]) => ({ classTsid: cls, label: ITEM_CATALOG[cls].label, count: n, icon: ITEM_CATALOG[cls].icon || '' }))
    .sort((a, b) => a.label.localeCompare(b.label))
    .slice(0, 80);
}

/**
 * Cultivation Mode's tray (CultPickerUI): the hint and your iMG on the left, each choice with its
 * name, art and cost, and the yard's expansions (HouseExpandYardDialog) on the right.
 */
export function cultivateModel(engine) {
  const st = activeCult();
  // Lane treeyard / Froughtful Villa root cellar: private yards with free-form cultivation and no Expand.
  const bog = isBogCellar(st);
  const back = isBackYard(st) || isTreeYard(st) || bog;
  const balcony = isBalcony(st);
  const choices = cultivationChoices(st, engine.pc);
  const balconyFull = balcony && !freeBalconySpots(st).length;
  const model = {
    mode: 'cultivate',
    title: BUILDER_TEXT.cultivateTitle,
    hint: BUILDER_TEXT.cultivateHint,
    closeLabel: 'Leave Cultivation Mode',
    onClose: () => setMode(engine, null),
    // HOMEMAIL / PORCH: the Mailbox, the Magic Rock and the Mail Dispatcher move in Cultivate too
    // (reimagined); this reaches them from the keys.
    bannerActions: [...(back || scene?.room !== 'street' ? [] : fixtureBannerActions(engine)), ...arrangeBannerActions(engine)],
    // ARRANGE: without Nudgery II, what teaches the greyed tools.
    bannerNote: arrangeNote(engine),
    bannerNoteClass: 'hb-arrange-note',
    trayLabel: 'Cultivation tray',
    stripLabel: bog ? BOG_APARTMENT_TEXT.cult.strip : balcony ? BALCONY_CULT_TEXT.strip : back ? 'Things to grow in your yard' : 'Things to grow on your street',
    stripKey: `cult:${bog ? 'bog_cellar' : balcony ? 'balcony' : back ? 'yard' : 'street'}`,
    // magic_rock.js howto_cultivate: "anything you cultivate on your home street will be usable by visitors; anything in your yard is private."
    aside: {
      text: placing?.kind === 'cultivation' ? (bog ? BOG_APARTMENT_TEXT.cult.carry : balcony ? BALCONY_CULT_TEXT.carry : 'Walk or point to where it goes, then Place it. Esc cancels.') : bog ? BOG_APARTMENT_TEXT.cult.choose : balcony ? BALCONY_CULT_TEXT.choose : cultChooseText(back),
      balance: `You have ◉ ${Math.floor(engine.pc.imagination || 0).toLocaleString('en-US')} iMG`,
    },
    note: bog
      ? BOG_APARTMENT_TEXT.cult.note
      : balcony
        ? balconyFull ? BALCONY_CULT_TEXT.full : BALCONY_CULT_TEXT.note
        : back
          ? 'Anything in your yard is private. Each one costs a little more than the last.'
          : 'Anything on your street can be used by visitors. Each one costs a little more than the last.',
    tiles: choices.map((row) => {
      const on = placing?.kind === 'cultivation' && !placing.moveId && placing.protoClass === row.protoClass;
      // The balcony's bed full: the card says Full (its hover the reason); short of iMG its price shows.
      const cost = balconyFull && row.reason === BALCONY_TEXT.full
        ? BALCONY_CULT_TEXT.fullCost
        : row.canPlace || row.reason.startsWith('Needs') || (balcony && !row.reason.startsWith('Requires')) ? `◉ ${row.cost.toLocaleString('en-US')}` : `Lv ${row.minLevel}`;
      return {
        kind: 'cult',
        img: cultivationIcon(row.protoClass),
        label: row.label,
        labelTop: true,
        cost,
        on,
        disabled: !row.canPlace,
        title: row.reason || `${row.label}: ${row.cost} iMG. Drag it onto your yard, or click it to carry it.`,
        ariaLabel: `${row.label}, ${row.canPlace ? `${row.cost} iMG` : row.reason}`,
        attrs: { 'data-cultivate': row.protoClass },
        onActivate: ({ keyboard }) => {
          if (on) return cancelCarry(engine);
          beginCultivate(engine, row.protoClass);
          // CultManager: what you carry rides at your feet; walk to move it, then Place.
          if (keyboard) {
            carryBy = 'avatar';
            pointer.inside = false;
            updateGhost(engine);
            syncFloating(engine, true);
            ui?.builder?.place?.focus?.({ preventScroll: true });
          }
        },
        onDragStart: (e) => startTrayDrag(engine, e, () => beginCultivate(engine, row.protoClass)),
        onDragMove: (e) => moveDrag(engine, e),
        onDragEnd: (e, how) => endDrag(engine, e, how),
      };
    }),
  };
  // The balcony, treehouse yard, and bog root cellar have no Expand (their size is fixed).
  if (balcony || isTreeYard(st) || bog) return model;
  if (back) {
    // HouseExpandYardDialog inside the house: "Expand your yard", one way (left), "Expand for Ni".
    const quote = quoteYardExpansion(st, engine.pc);
    return {
      ...model,
      trayActionsLabel: 'Expand your yard',
      trayActions: [{
        label: quote.count ? `← Expand for ${quote.cost.toLocaleString('en-US')}i` : 'Expand',
        disabled: !quote.ok,
        title: quote.msg || '',
        attrs: { 'data-home-expand': 'yard' },
        onClick: () => growYard(engine, 'left'),
      }],
      trayActionsNote: quote.count
        ? `This yard can be expanded ${quote.count} more ${quote.count === 1 ? 'time' : 'times'}.`
        : "This yard can't be expanded anymore.",
    };
  }
  const left = quoteYardExpansion(cult, engine.pc, 'left');
  const right = quoteYardExpansion(cult, engine.pc, 'right');
  return {
    ...model,
    trayActionsLabel: 'Expand your street',
    trayActions: [
      { label: `← Left ◉ ${left.cost.toLocaleString('en-US')}`, disabled: !left.ok, title: left.msg || '', ariaLabel: `Expand left for ${left.cost} iMG`, attrs: { 'data-home-expand': 'left' }, onClick: () => growYard(engine, 'left') },
      { label: `Right ◉ ${right.cost.toLocaleString('en-US')} →`, disabled: !right.ok, title: right.msg || '', ariaLabel: `Expand right for ${right.cost} iMG`, attrs: { 'data-home-expand': 'right' }, onClick: () => growYard(engine, 'right') },
    ],
    trayActionsNote: `${left.countLeft} left and ${right.countRight} right expansions remain.`,
  };
}

/** A selected cultivation's actions, floating by it: Restore, Nudge, Remove, Pour Wine of the Dead. */
function cultivationPop(engine) {
  if (selected?.kind !== 'cultivation' || placing) return null;
  const st = activeCult();
  const item = st.items.find((row) => row.id === selected.id);
  if (!item) return null;
  const def = cultivationDef(item.protoClass);
  const nudge = engine.learnedSkills.includes('nudgery_1');
  const balconySwap = isBalcony(st) && st.items.length >= 2;
  const canMove = nudge || balconySwap;
  const isTower = def.kind === 'tower';
  const wine = countItem(engine.inv, WOTD) > 0;
  const running = item.depleted && projectApi.inProgress(restoreJobId(item, st));
  const life = Math.round(lifespanMultiplier(item) * 100);
  const actions = [
    { label: balconySwap && !nudge ? 'Swap' : 'Nudge', disabled: !canMove, title: balconySwap && !nudge ? 'Swap spots with the other balcony planting' : nudge ? 'Move it along the yard' : 'Needs the Nudgery skill', attrs: { 'data-home-action': 'nudge' }, onClick: () => { beginNudge(engine, item.id); carryBy = 'avatar'; pointer.inside = false; syncFloating(engine, true); ui?.builder?.place?.focus?.({ preventScroll: true }); } },
    {
      label: 'Remove',
      disabled: item.endClass === TOWER_CHASSIS || running,
      title: item.endClass === TOWER_CHASSIS ? 'A finished Tower stays.' : running ? 'Pour some Wine of the Dead to cancel the project first.' : '',
      attrs: { 'data-home-action': 'remove' },
      onClick: () => confirmRemove(engine),
    },
  ];
  if (item.depleted) {
    actions.unshift({ label: 'Restore', primary: true, attrs: { 'data-home-action': 'restore' }, onClick: () => projectApi.open(engine, restoreJobId(item, st)) });
  }
  if (!isTower && (running || !item.depleted)) {
    actions.push({
      label: 'Pour Wine of the Dead',
      disabled: !wine,
      title: wine ? (item.depleted ? 'Cancel the restore project' : 'Wear it out now (its restore will not lengthen its life)') : 'You need a Wine of the Dead.',
      attrs: { 'data-home-action': 'wotd' },
      onClick: () => pourWine(engine, item.id),
    });
  }
  const sub = isTower
    ? (item.endClass === TOWER_CHASSIS ? 'Built. Step inside to decorate its floors.' : 'A Tower project. Click it in the yard to see what it needs.')
    : item.depleted
      ? `Worn out. A Restore project brings it back${item.wotd ? '' : ` with ${Math.round(Math.min(2, lifespanMultiplier(item) + 0.05) * 100)}% of its lifespan`}.`
      : `Lifespan ${Math.round(lifespanLeft(item, qaWear(engine)) * 100)}% (${usesLeft(item, qaWear(engine))} uses left; ${life}% of the original).`;
  return {
    key: `c:${item.id}:${item.depleted ? 1 : 0}:${running ? 1 : 0}:${wine ? 1 : 0}:${nudge ? 1 : 0}:${fineTouch(engine) ? 1 : 0}:${sub}`,
    title: isTower ? towerApi.label() : item.depleted ? `${def.label} (worn out)` : def.label,
    sub,
    actions,
    // ARRANGE: where it stands (everyone), and on touch the nudge pad (Nudgery II, along the yard only).
    extra: arrangePopParts(engine, { vertical: false }),
  };
}

/**
 * The cultivation menu tile and the carried placement art: the proto item's own
 * icon, as the original drew them (CultButton.as show: ItemIconView(choice.class_id,
 * 'iconic'); CultCarryUI.as: ItemIconView(proto tsid, '1')). Tiny Speck's proto
 * icons (glitch-items misc/proto, CC0) are in assets/sprites/icons/proto_*.png. The
 * Tower keeps its built-stage art (js/home-tower.js).
 */
export function cultivationIcon(protoClass) {
  const def = cultivationDef(protoClass);
  if (def?.kind === 'tower') return 'assets/sprites/home-tower/proto_3.webp';
  return `assets/sprites/icons/${protoClass}.webp`;
}

// ---------------------------------------------------------------------------
// Actions
// ---------------------------------------------------------------------------

function setMode(engine, next) {
  if (next && !scene) return;
  // Nudgery III: a group mid-drag goes back; the picked pieces are let go.
  if (groupDrag) endGroupDrag(engine, true);
  if (thingGroupDrag) endThingGroupDrag(engine, true);
  clearPicked();
  wiring = null;
  engine.setData?.('homeWiring', '');
  pickBox = null;
  layoutsOpen = false;
  builtinsOpen = false;
  const endsCultivation = mode === 'cultivate' && next !== 'cultivate';
  // G1284: leaving Decoration or Cultivation Mode, as saveHomeImg after HandOfDecorator.as 952 / CultManager.as 201.
  const endsEditing = (mode === 'decorate' || mode === 'cultivate') && next !== mode ? mode : '';
  closeUpgradePicker(true);
  // HandOfDecorator.as 937: leaving Decoration Mode ends HouseExpandDialog.
  if (next !== 'decorate') closeHouseExpandDialog(engine);
  const opensDecorate = next === 'decorate' && mode !== 'decorate';
  mode = next;
  if (opensDecorate) makeItYours(engine, 'decorate');
  placing = null;
  selected = null;
  if (drag?.source === 'builtin') {
    clearBuiltinGhost();
    showWorldDropTip('');
  }
  drag = null;
  packDrag = null;
  stackCarry = null;
  drawPackMarker(engine, null);
  drawStackSelection(engine);
  carryBy = 'pointer';
  heldPan.clear();
  setHover(engine, null);
  stopStamping(engine);
  // PackDisplayManager: entering Decoration Mode opens the Furniture tab.
  if (next === 'decorate' && (!tab || tab === 'house' || tab === 'pack')) tab = 'furniture';
  destroyGhost();
  if (mode === 'cultivate') drawCultivationMarkers(engine);
  else if (scene) {
    scene.markers?.destroy({ children: true });
    scene.markers = null;
  }
  if (scene?.room === 'interior') renderFurniture(engine);
  // ARRANGE: the grid shows while a mode is on (Nudgery II, grid on).
  drawArrangeGridNow(engine);
  renderBar(engine);
  publish(engine);
  if (endsCultivation) endCultivationMode(engine);
  if (endsEditing) homePictureStale(engine, endsEditing);
  // #913: leaving Decoration Mode snaps the corner map again (HandOfDecorator.as end() 951).
  if (endsEditing) resnapMiniMap(engine, endsEditing);
}

/**
 * cultivation_mode_ended (main.js 6062-6068): the location's Magic Rock hears
 * it (doCultivationModeEnded 564-572). Both home rooms have one in the source.
 */
function endCultivationMode(engine) {
  const lines = cultivationModeEnded(rockFlags);
  if (!lines) return;
  engine.save?.();
  engine.setData('homeRockLast', 'good_work');
  publish(engine);
  rockSays(engine, lines);
}

/**
 * TSMainView.as shiftCKeyHandler 816-828: shift+C ends cultivation mode with
 * CLICK_SUCCESS, or asks the server to start it (HouseManager.as
 * startCultivation 102-118): CLICK_SUCCESS and the mode when the location
 * offers cultivation choices, CLICK_FAILURE otherwise. Away from home the
 * location has no cultivation_start (main.js doCultivationStart 7496), so the
 * request fails and only the click is heard (G231); a Tower floor offers no
 * choices. Returns 'on' | 'off' | 'failed'.
 */
function toggleCultivateKey(engine) {
  if (mode === 'cultivate') {
    engine.playSound?.('CLICK_SUCCESS', { volume: 0.32 });
    setMode(engine, null);
    return 'off';
  }
  const ctx = engine.homeContext?.() || {};
  if (!ctx.inHome || !ctx.owned || !scene || scene.construction || !inYard()) {
    engine.playSound?.('CLICK_FAILURE', { volume: 0.4 });
    return 'failed';
  }
  engine.playSound?.('CLICK_SUCCESS', { volume: 0.32 });
  setMode(engine, 'cultivate');
  return 'on';
}

function beginPlacing(engine, classTsid, from = null, style = null) {
  // #782: the House Radio plays in the house, never on a Tower floor, so it is never placed there;
  // #995: one stands in each place (the house, your apartment) at most.
  const radioNo = classTsid === HOUSE_RADIO_CLASS ? houseRadioRefusalHere() : '';
  if (radioNo) {
    engine.toast?.(radioNo, 2600);
    return;
  }
  placing = { kind: 'furniture', classTsid, from };
  carryBy = 'pointer';
  stopStamping(engine);
  // G358: an upgraded piece from storage (its index in decor.styles[class]).
  if (Number.isInteger(style)) {
    placing.style = style;
    placing.upgradeId = decor.styles?.[classTsid]?.[style]?.upgradeId || '';
  }
  selected = null;
  makeGhost(engine);
  renderFurniture(engine);
  renderBar(engine);
}

function beginMove(engine, id, grab = null) {
  const item = placedItem(decor, id);
  if (!item) return;
  // #634: a placed Door is carried too, but only slides along its own floor (doFurnitureMove
  // main.js 7058-7062 keeps its y; HandOfDecorator.as 1269-1273 keeps the drag on its plat).
  // Its pick-up stays refused (the lift check on Pick up and on the tray).
  placing = { kind: 'furniture', classTsid: item.classTsid, moveId: id, upgradeId: item.upgradeId || '' };
  // G1136: HandOfDecorator.as 1280-1286 drags a piece by where it was grabbed (drag_offset_pt), so a
  // piece picked up by its middle stays on its plat until it is pulled to another.
  // `grab` is where a press on the piece began (world); else the pointer, when it is on the piece.
  // #994: in x too, and for every piece (drag_offset_pt.x and .y, 1285-1286, for any furniture), so a
  // wall piece picked up by its edge stays under the pointer there instead of centring on it.
  const off = moveGrabOffset(item, furnitureBounds(item), grab || (pointer.inside ? pointer : null), roomX0(), Boolean(grab), roomY0());
  if (off) Object.assign(placing, { grabDx: off.dx, grabDy: off.dy });
  carryBy = 'pointer';
  setHover(engine, null);
  makeGhost(engine);
  renderFurniture(engine);
  renderBar(engine);
}

/** CultManager.as 119-124: the placement warning's confirm. */
export const CULT_WARNING_TEXT = Object.freeze({ title: 'Are you sure?', yes: 'Yes, Do It!!', no: 'No, Forget It' });

function beginCultivate(engine, protoClass, opts = {}) {
  const def = cultivationDef(protoClass);
  if (def?.warning && !opts.confirmed) {
    // cultivation_get_available placement_warning before the Tower plans are bought, asked with
    // CultManager.as warning_cdVO 119-126: "Are you sure?", Yes, Do It!! / No, Forget It.
    confirmDialog(engine, {
      title: CULT_WARNING_TEXT.title,
      kicker: def.label,
      beats: [{ text: def.warning, response: CULT_WARNING_TEXT.yes }],
      yes: CULT_WARNING_TEXT.yes,
      no: CULT_WARNING_TEXT.no,
      onYes: () => beginCultivate(engine, protoClass, { confirmed: true }),
    });
    return;
  }
  placing = { kind: 'cultivation', protoClass };
  carryBy = 'pointer';
  selected = null;
  makeGhost(engine);
  drawCultivationMarkers(engine);
  renderBar(engine);
}

function beginNudge(engine, id) {
  const item = activeCult().items.find((row) => row.id === id);
  if (!item) return;
  placing = { kind: 'cultivation', protoClass: item.protoClass, moveId: id };
  carryBy = 'pointer';
  makeGhost(engine);
  renderBar(engine);
}

function openStore(engine) {
  engine.openShop?.(furnitureStoreProfile());
}

/** Whether the shared vendor panel shows the Furniture Store. */
function storeOpen(engine) {
  return Boolean(engine.shopOpen?.(furnitureStoreProfile().key));
}

/** The tray's Furniture Store button (#743): opens the store, or closes it when it is open. */
function toggleStore(engine) {
  if (storeOpen(engine)) engine.closeShop?.();
  else openStore(engine);
}

/** #813: the line a new pattern says; one papered wall section says "a section", not "your one wall". */
export function swatchLine(kind, result) {
  if (kind === 'wall' && result?.segment != null) return `You changed a section of your wall to ${result.name}.`;
  return `You changed your ${kind === 'wall' ? 'wallpaper' : kind} to ${result?.name}.`;
}

/**
 * I571: a swatch in a Bog apartment: "This room" (`podId`) papers that pod only, else the whole apartment,
 * every pod with its own look of that kind included (home-decor.js setBogPodTexture / setBogTextureEverywhere).
 * Same checks as any room's (a Lab swatch needs its tier). Mutates `state`. PURE but for `state`.
 */
export function applyBogSwatch(state, layout, scope, kind, key, { podId = null, segment = null, includeLab = false, labTier = 0 } = {}) {
  const opts = { ...(segment != null ? { segment } : {}), includeLab, labTier };
  if (scope === 'room' && podId) return setBogPodTexture(state, layout, podId, kind, key, opts);
  return setBogTextureEverywhere(state, kind, key, opts);
}

/** I571: the activity line for one pod's new pattern. */
export function bogPodSwatchLine(kind, result) {
  const what = kind === 'wall' ? (result?.segment != null ? 'a section of the wall' : 'the walls') : `the ${kind}`;
  return `You changed ${what} in one room of your apartment to ${result?.name}.`;
}

function applySwatch(engine, kind, key, opts = {}) {
  const labTier = testerLabUnlockedTier(engine);
  const bog = inBogApartment();
  const { podId = null, ...rest } = opts;
  const result = bog
    ? applyBogSwatch(decor, scene?.bogStyle || activeBogStyleNow(), bogPaintScope, kind, key, { ...rest, podId, includeLab: labTier >= 1, labTier })
    : setHomeTexture(decor, kind, key, { ...rest, includeLab: labTier >= 1, labTier });
  if (!result.ok) return result;
  if (kind === 'ceiling') syncHouseRoofHatchTexture(engine);
  engine.playSound?.('UI_TOGGLE', { volume: 0.45 });
  engine.pushActivity(result.podId ? bogPodSwatchLine(kind, result) : swatchLine(kind, result));
  // #913: the corner map snaps the room again once the new pattern has drawn (HandOfDecorator.as
  // onHomeDecoChangeMsgSuccess 885-887 -> maybeResnapMiniMap after a wall, ceiling or floor change).
  scene?.background?.redraw?.(null, { drawn: () => resnapMiniMap(engine, `swatch:${kind}`) });
  renderBar(engine);
  publish(engine);
  engine.save();
  return result;
}

function runFurnitureAction(engine, action, arg) {
  if (selected?.kind !== 'furniture') return null;
  const id = selected.id;
  let result;
  // ARRANGE: a flip, diagonal screen angle, frame orientation, foreground toggle, or layer change is a move to undo.
  const arrangeStart = ['flip', 'angle', 'orientation', 'plate', 'forward', 'back', 'foreground'].includes(action) ? captureArrange(engine, 'furniture') : null;
  const bogOpt = inBogApartment()
    ? { bogStyle: scene?.bogStyle || activeBogStyleNow() }
    : (inApartment() ? { bogStyle: false } : null);
  if (action === 'flip') {
    result = flipFurniture(decor, id);
    // #913: a flip moves nothing, so the map's change key never sees it: ask for the snap.
    if (result?.ok) resnapMiniMap(engine, 'flip');
    if (result?.ok) makeItYours(engine, 'flipped');
  }
  else if (action === 'angle') {
    result = angleFurniture(decor, id, arg ?? null, bogOpt);
    if (result?.ok) resnapMiniMap(engine, 'angle');
  }
  else if (action === 'orientation') {
    result = toggleSnapFrameOrientation(decor, id, arg ?? null, bogOpt);
    if (result?.ok) resnapMiniMap(engine, 'orientation');
  }
  else if (action === 'plate') result = setSwitchPlate(placedItem(decor, id), arg ?? null);
  else if (action === 'forward') result = restackFurniture(decor, id, false);
  else if (action === 'back') result = restackFurniture(decor, id, true);
  else if (action === 'foreground') {
    const prev = placedItem(decor, id);
    const prevX = prev?.x;
    const prevY = prev?.y;
    result = toggleForegroundFurniture(decor, id, arg ?? null, bogOpt);
    if (result?.ok && Number.isFinite(prevX) && Number.isFinite(prevY)) {
      const dx = result.item.x - prevX;
      const dy = result.item.y - prevY;
      if (dx || dy) {
        let carried = 0;
        for (const row of roomStackRows(engine)) {
          if (row.on !== id) continue;
          row.x += dx;
          row.y += dy;
          carried += 1;
        }
        if (carried) engine.droppedItemsChanged?.();
        for (const t of placedThings(engine)) {
          if (t.row.on !== id) continue;
          t.row.x += dx;
          t.row.y += dy;
          t.moved(engine);
        }
        resnapMiniMap(engine, 'foreground');
      }
    }
  }
  else if (action === 'pickup') {
    const door = placedItem(decor, id)?.classTsid === DOOR_CLASS
      ? doorLiftCheck(floors, houseFloorHere() ?? -1, id, { inProgress: doorJobStarted() })
      : null;
    // HOMES3 (multiplayer): a piece for sale stays put (furniture_bed.js:70 "You have to stop selling it first.").
    const sale = houseFloorHere() === 0 || (inTower() && !scene?.construction) ? engine.query?.('furnitureSaleLock', decor, id, engine) : null;
    // Ticket 51 (bag_furniture_sdb.js canPickup 872): a box with currants on it (online, the site's) stays put too.
    const income = houseFloorHere() === 0 && placedItem(decor, id)?.classTsid === 'bag_furniture_sdb' ? Number(engine.query?.('storagePickupIncome', id, engine)) || 0 : 0;
    const held = income > 0 ? storagePickupLock(placedItem(decor, id), { income }) : '';
    // #1425: picking up a strung Glitchmas Tree returns its String of Lights to the pack; refuse if the pack has no room.
    const rootPiece = placedItem(decor, id);
    const strungCount = rootPiece
      ? [rootPiece, ...riders(decor, id)].filter((row) => row.classTsid === KEEPSAKE_CLASS && row.strung === true).length
      : 0;
    const lightsRoom = strungCount > 0 ? engine.query?.('packRoom', STRING_CLASS, strungCount, engine) : Infinity;
    if (strungCount > 0 && Number.isFinite(lightsRoom) && lightsRoom < strungCount && !(door && !door.ok) && !(typeof sale === 'string' && sale) && !held) {
      result = { ok: false, reason: 'pack', msg: 'Your pack is full. Make room for the String of Lights before picking up the Glitchmas Tree.' };
    } else {
      result = door && !door.ok ? { ok: false, reason: 'door', msg: door.msg }
        : typeof sale === 'string' && sale ? { ok: false, reason: 'sale', msg: sale }
          : held ? { ok: false, reason: 'not_empty', msg: held } : pickUpFurniture(decor, id);
    }
    if (result.ok && door?.role === 'pending') {
      // A Door picked up before its project started takes the project with it.
      const jobId = doorJobId(floors);
      clearPendingDoor(floors);
      if (jobId) projectApi.unregister(jobId, { dropRow: true });
      doorLast = 'lifted';
      setTimeout(() => engine.refreshHomeScene?.(), 0);
    }
    if (result.ok) {
      if (result.strings > 0) {
        ensureItem(STRING_CLASS, { ...STRING_ITEM, tags: [...STRING_ITEM.tags] });
        addItem(engine.inv, STRING_CLASS, result.strings);
        engine.refreshPack?.();
        engine.updateHud?.();
      }
      selected = null;
      const pickedNames = result.pieces.map((p) => pieceLabel(p, furnitureDef(p.classTsid).label)).join(', ');
      if (result.strings > 0) {
        const lightsLabel = result.strings === 1 ? 'the String of Lights' : `${result.strings} Strings of Lights`;
        const msg = `You picked up the ${pickedNames} and returned ${lightsLabel} to your pack.`;
        engine.pushActivity(msg);
        engine.toast?.(msg);
      } else {
        engine.pushActivity(`You picked up the ${pickedNames}. It went into your furniture storage.`);
      }
      makeItYours(engine, 'putAway');
    }
  } else if (action === 'deposit') {
    const n = engine.inv[arg] || 1;
    // #922: tools go in with their wear; #1055: each copy with its own words too.
    const leaving = leavingStack(engine, arg, n);
    result = displayDeposit(decor, engine.inv, id, arg, n, { points: leaving.points, tags: leaving.tags, loses: boxLoses(engine, arg, n) });
    if (result.ok) engine.refreshPack();
  } else if (action === 'withdraw') {
    result = withdrawWhatFits(engine, id);
  } else if (action === 'floor') {
    result = boxToFloor(engine, id);
  }
  if (result && !result.ok && result.msg) engine.toast(result.msg);
  if (result?.ok && arrangeStart) commitArrange(engine, arrangeStart);
  renderFurniture(engine);
  renderBar(engine);
  engine.save();
  return result;
}

/**
 * Take out: what the pack has room for (G1204, as the box's remove in play does: features/home-storage-feature.js
 * openRemove). bag_furniture_sdb.js remove 538-546 put back what pc.addItemStack could not take and said
 * "You don't have enough room for all of that!"; a pack with no room at all takes nothing.
 */
function withdrawWhatFits(engine, id) {
  const box = placedItem(decor, id);
  const cls = box?.display?.classTsid;
  if (!cls) return { ok: false, reason: 'empty' };
  const room = engine.query?.('packRoom', cls, box.display.count, engine);
  const fits = Number.isFinite(room) ? Math.min(box.display.count, Math.max(0, Math.floor(room))) : box.display.count;
  if (fits < 1) return { ok: false, reason: 'pack', msg: STORAGE_TEXT.noRoom };
  const result = displayWithdraw(decor, engine.inv, id, fits);
  if (!result.ok) return result;
  ownCopiesBack(engine, cls, result.points, result.tags);
  engine.refreshPack();
  if (box.display?.count > 0) engine.toast(STORAGE_TEXT.noRoom);
  return result;
}

/**
 * G1205 (#384): Set down, what a box holds onto the floor beside it, never through the pack: the way
 * back of #473's floor-to-box drag (stackIntoBox). Glitch had no such verb (bag_furniture_sdb.js
 * remove 495-575 went only to the pack), so this is the remake's own Decoration Mode button. The box
 * and the room's dropped stacks each see one move, as stackIntoBox's do (the ledger counts both).
 */
function boxToFloor(engine, id) {
  const box = placedItem(decor, id);
  const cls = box?.display?.classTsid;
  if (!cls || !engine.dropWorldStack) return { ok: false, reason: 'empty' };
  const b = furnitureBounds(box);
  const right = stackSurfaceAt(decor, b.x + b.w + 24, INTERIOR.floorY);
  // Against the room's right end the floor spot is under the box: the left side instead.
  const spot = right.x > b.x + b.w ? right : stackSurfaceAt(decor, b.x - 24, INTERIOR.floorY);
  const out = {};
  const taken = displayWithdraw(decor, out, id);
  if (!taken.ok) return taken;
  // #922: tools go down with their own wear, as a Drop's do; #1055: each copy with its own words.
  const res = engine.dropWorldStack(cls, taken.qty, spot.x + roomX0(), spot.y, taken.points, taken.tags, { merge: true });
  if (!res?.ok) {
    displayDeposit(decor, out, id, cls, taken.qty, { points: taken.points, tags: taken.tags });
    return { ok: false, reason: res?.reason || 'drop', msg: res?.msg || '' };
  }
  settleRoomStacks(engine);
  engine.playSound?.('ITEM_DROP', { volume: 0.45 });
  const label = nameOfItem(cls);
  engine.pushActivity(`You set down ${taken.qty}× ${label} from the Storage Display Box.`);
  engine.setData('homeStackLast', `floor:${id}:${cls}:${taken.qty}`);
  return { ok: true, classTsid: cls, qty: taken.qty };
}

function expandHouse(engine) {
  // Your apartment (js/apartment.js) is the size its art is: Glitch's apartments had no expansions. The treehouse neither.
  if (inApartment()) return { ok: false, reason: 'apartment' };
  if (inTreehouse()) return { ok: false, reason: 'treehouse' };
  const result = inTower() ? expandInterior(decor, engine.inv) : expandHouseFloors(floors, houseDecor, engine.inv);
  if (!result.ok) {
    engine.toast(result.msg || 'You cannot expand right now.');
    return result;
  }
  engine.pushActivity(`You added a wall segment. Your house is now ${result.wallSegments} segments wide.`);
  engine.toast('A little more room to live in.', 2200);
  engine.refreshPack();
  engine.save();
  engine.refreshHomeScene?.();
  return result;
}

// ---------------------------------------------------------------------------
// #687: HouseExpandDialog (DecorateToolbarUI Expand -> houses_extend)
// ---------------------------------------------------------------------------

/**
 * Decoration Mode's Expand opens this whether or not the player can pay, as the original did
 * (DecorateToolbarUI.as 319-320): "The next expansion will cost:", a row per item with what is still
 * missing, and "Use these items to expand your house", off with its tip while something is short
 * (HouseExpandDialog.as 248, 109, 579-588). It stays open after an expansion and shows the next one's
 * cost (HouseManager.as onExpandReply leaves it open; the server's new costs redraw it), and it
 * redraws while open as the pack changes (registerChangeSubscriber). Every floor grows together.
 */
function openHouseExpandDialog(engine, kind = 'house') {
  // #789: in a Tower, Classic's Add floor opens the dialog's TYPE_FLOOR (towerFloorView); Expand is the house's.
  if (!ensureUi(engine) || (kind === 'tower') !== inTower() || inApartment() || inTreehouse()) return false;
  expandKind = kind;
  if (!ui.expand) {
    ui.expand = el('section', { class: 'hb-pop hb-expand', id: 'homes-expand', hidden: true, role: 'dialog', 'aria-labelledby': 'homes-expand-title' });
    ui.expand.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      closeHouseExpandDialog(engine);
    });
    ui.root.append(ui.expand);
  }
  expandOpen = true;
  drawHouseExpandDialog(engine, true);
  ui.expand.querySelector('[data-home-expand-go]:not(:disabled), [data-home-expand-ok], .hb-close')?.focus({ preventScroll: true });
  return true;
}

function closeHouseExpandDialog(engine) {
  expandOpen = false;
  expandDrawn = '';
  if (ui?.expand) ui.expand.hidden = true;
  engine?.setData?.('homeExpandDialog', '');
}

/** What the dialog depends on: the house, the floor project, and what the player holds of each item. */
function houseExpandKey(engine) {
  const inv = engine.inv || {};
  return `${houseDecor.wallSegments}:${floorCount(floors)}:${floors.pending ? 1 : 0}:${inv.wall_segment || 0}:${inv.grade_aa_earth_block || 0}:${inv.girder || 0}`;
}

function drawHouseExpandDialog(engine, force = false) {
  if (!expandOpen || !ui?.expand) return;
  if (mode !== 'decorate' || (expandKind === 'tower') !== inTower()) {
    closeHouseExpandDialog(engine);
    return;
  }
  if (expandKind === 'tower') {
    drawTowerFloorDialog(engine, force);
    return;
  }
  const key = houseExpandKey(engine);
  if (!force && key === expandDrawn) return;
  expandDrawn = key;
  const view = houseExpandView(floors, houseDecor, engine.inv);
  const box = ui.expand;
  const head = el('div', { class: 'hb-pop-head hb-expand-head' }, [
    el('strong', { id: 'homes-expand-title', text: view.title }),
    el('button', { type: 'button', class: 'hb-close', 'aria-label': 'Close', title: 'Close', text: '×', onclick: () => closeHouseExpandDialog(engine) }),
  ]);
  const parts = [head];
  if (view.rows.length) {
    parts.push(el('ul', { class: 'hb-expand-reqs' }, view.rows.map((row) => el('li', { class: `hb-expand-req${row.need > 0 ? ' is-short' : ''}`, 'data-expand-item': row.classTsid }, [
      el('img', { class: 'hb-expand-ic', src: `assets/sprites/icons/${row.classTsid}.webp`, alt: '', width: 40, height: 40 }),
      el('span', { class: 'hb-expand-count', text: `${row.count}x` }),
      el('span', { class: 'hb-expand-name', text: row.label }),
      el('span', { class: 'hb-expand-status', text: expandRowStatus(row) }),
    ]))));
  }
  if (view.made) parts.push(el('p', { class: 'hb-expand-made', text: view.made }));
  const actions = el('div', { class: 'hb-actions hb-expand-actions' });
  if (view.maxed) {
    actions.append(el('button', { type: 'button', class: 'hb-bt', 'data-home-expand-ok': '1', text: view.button.label, onclick: () => closeHouseExpandDialog(engine) }));
  } else {
    actions.append(el('button', {
      type: 'button',
      class: 'hb-bt primary',
      'data-home-expand-go': '1',
      disabled: view.button.disabled,
      title: view.button.tip || false,
      'aria-describedby': view.button.tip ? 'homes-expand-tip' : false,
      text: view.button.label,
      onclick: () => {
        const res = expandHouse(engine);
        engine.playSound?.(res?.ok ? 'CLICK_SUCCESS' : 'CLICK_FAILURE', { volume: 0.32 });
        renderBar(engine);
        drawHouseExpandDialog(engine, true);
        ui?.expand?.querySelector('[data-home-expand-go]:not(:disabled), [data-home-expand-ok], .hb-close')?.focus({ preventScroll: true });
      },
    }));
    // The tip is on screen too: a phone has no hover.
    if (view.button.tip) actions.append(el('p', { class: 'hb-expand-tip', id: 'homes-expand-tip', text: view.button.tip }));
  }
  parts.push(actions);
  parts.push(el('p', { class: 'hb-expand-left' }, [view.count, ...(view.unexpand ? [el('br'), EXPAND_DIALOG.unexpand] : [])]));
  box.replaceChildren(...parts);
  box.hidden = false;
  engine.setData?.('homeExpandDialog', view.maxed ? 'max' : view.ok ? 'ready' : view.button.tip === EXPAND_DIALOG.lockedTip ? 'locked' : 'short');
}

/**
 * #789: Classic's Add floor dialog in a Tower (HouseExpandDialog TYPE_FLOOR away from home): what the
 * next floor takes, with what you hold of each (HouseExpandReqUI), the work, and "Click here to get
 * going!" (LINK_ADD_TOWER_FLOOR -> houses_expand_tower, inc_houses.js 1579-1589), which starts the
 * floor project; full or already building, it says so over an Okay button.
 */
function drawTowerFloorDialog(engine, force = false) {
  const costs = towerApi.expandCosts();
  const inv = engine.inv || {};
  const key = `tower:${costs.count}:${costs.locked ? 1 : 0}:${Object.keys(costs.items || {}).map((cls) => inv[cls] || 0).join(',')}`;
  if (!force && key === expandDrawn) return;
  expandDrawn = key;
  // As the house's rows: "8x" over the item's own name (HouseExpandReqUI).
  const name = (cls) => nameOfItem(cls);
  const view = towerFloorView(costs, inv, name);
  const box = ui.expand;
  const parts = [el('div', { class: 'hb-pop-head hb-expand-head' }, [
    el('strong', { id: 'homes-expand-title', text: view.title }),
    el('button', { type: 'button', class: 'hb-close', 'aria-label': 'Close', title: 'Close', text: '×', onclick: () => closeHouseExpandDialog(engine) }),
  ])];
  if (view.rows.length) {
    parts.push(el('ul', { class: 'hb-expand-reqs' }, view.rows.map((row) => el('li', { class: `hb-expand-req${row.need > 0 ? ' is-short' : ''}`, 'data-expand-item': row.classTsid }, [
      el('img', { class: 'hb-expand-ic', src: `assets/sprites/icons/${row.classTsid}.webp`, alt: '', width: 40, height: 40 }),
      el('span', { class: 'hb-expand-count', text: `${row.count}x` }),
      el('span', { class: 'hb-expand-name', text: row.label }),
      el('span', { class: 'hb-expand-status', text: expandRowStatus(row) }),
    ]))));
  }
  for (const line of view.work) parts.push(el('p', { class: 'hb-expand-made hb-expand-work', text: line }));
  const actions = el('div', { class: 'hb-actions hb-expand-actions' });
  if (view.button.start) {
    actions.append(el('button', {
      type: 'button',
      class: 'hb-bt primary',
      'data-home-expand-go': 'tower',
      text: view.button.label,
      onclick: () => {
        const res = towerApi.beginExpansion(engine);
        engine.playSound?.(res?.ok ? 'CLICK_SUCCESS' : 'CLICK_FAILURE', { volume: 0.32 });
        closeHouseExpandDialog(engine);
        renderBar(engine);
        // tower_move_players: the feature takes the owner up to the floor under construction.
        if (res?.ok) engine.toast('Up to the new floor: the Workbench is there.', 2600);
      },
    }));
  } else {
    actions.append(el('button', { type: 'button', class: 'hb-bt', 'data-home-expand-ok': '1', text: view.button.label, onclick: () => closeHouseExpandDialog(engine) }));
  }
  parts.push(actions);
  parts.push(el('p', { class: 'hb-expand-left', text: view.count }));
  box.replaceChildren(...parts);
  box.hidden = false;
  engine.setData?.('homeExpandDialog', `tower-${view.state}`);
}

/** HouseExpandDialog TYPE_UNEXPAND: what comes back, "2 Wall Segments and 1 Urth Block" (G1334). */
function refundList(items) {
  const parts = Object.entries(items).map(([cls, n]) => `${n} ${nameOfItem(cls, n)}`);
  return parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}` : parts.join('');
}

/**
 * G1327: what lies on the ground in the last 300 px moves 150 px left with the furniture
 * (inc_homes.js homes_unexpand 166-172 moved every item in the location, the stacks too): the
 * save's own stacks on every floor of the house (or on the Tower floor stood on) here, and the
 * shared ones (drops.go) through the server, which moves them on its floors in one go. `edge`: the
 * room x the stretch starts at. A server or a game from before leaves the shared ones where they
 * were (the floor's lowest line still holds them up, they settle onto it, walk-surface.js settleStackY).
 */
function shiftUnexpandedStacks(engine, edge) {
  if (!Number.isFinite(edge)) return 0;
  const places = inTower()
    ? [[towerDropTsid(scene.tower), 0]]
    : [[HOME_INTERIOR_TSID, savedHouseX ?? houseX0()], ...floors.upper.map((_, i) => [`${HOUSE_FLOOR_DROP_PREFIX}${i + 1}`, 0])];
  let moved = 0;
  for (const [tsid, x0] of places) moved += shiftRowsFrom(ownGroundRows(engine, tsid), x0 + edge, -SEGMENT_W);
  if (moved) engine.droppedItemsChanged?.();
  engine.query?.('homeStacksShifted', { from: edge, dx: -SEGMENT_W }, engine);
  engine.setData('homeUnexpandStacks', String(moved));
  return moved;
}

/** DecorateToolbarUI Un-expand -> HouseExpandDialog -> its confirm dialog -> houses_unexpand. */
function confirmUnexpand(engine) {
  if (inApartment()) return { ok: false, reason: 'apartment' };
  if (inTreehouse()) return { ok: false, reason: 'treehouse' };
  const quote = inTower() ? quoteInteriorUnexpand(decor) : quoteHouseUnexpand(floors, houseDecor);
  if (!quote.ok) {
    engine.toast(quote.msg, 2400);
    return quote;
  }
  confirmDialog(engine, {
    title: UNEXPAND_TEXT.title,
    kicker: 'Decorate',
    beats: [
      { text: `${UNEXPAND_TEXT.body} ${Object.keys(quote.items).length ? `${UNEXPAND_TEXT.refund} ${refundList(quote.items)}.` : UNEXPAND_TEXT.noRefund}`, response: 'Un-expand it' },
      { text: UNEXPAND_TEXT.confirm, response: UNEXPAND_TEXT.yes },
    ],
    yes: UNEXPAND_TEXT.yes,
    no: UNEXPAND_TEXT.no,
    onYes: () => unexpandHouse(engine),
  });
  return quote;
}

function unexpandHouse(engine) {
  if (inApartment()) return { ok: false, reason: 'apartment' };
  if (inTreehouse()) return { ok: false, reason: 'treehouse' };
  const result = inTower() ? unexpandInterior(decor, engine.inv) : unexpandHouseFloors(floors, houseDecor, engine.inv);
  if (!result.ok) {
    engine.toast(result.msg || UNEXPAND_TEXT.min);
    return result;
  }
  // homes_unexpand moves players standing in the last 300 px over too.
  const p = engine.player;
  if (p && houseFloorHere() != null && p.x - roomX0() >= result.edge) p.x -= 150;
  shiftUnexpandedStacks(engine, result.edge);
  engine.pushActivity(Object.keys(result.items).length ? `You un-expanded your house. Refunded: ${refundList(result.items)}.` : 'You un-expanded your house.');
  engine.refreshPack();
  engine.save();
  engine.refreshHomeScene?.();
  renderBar(engine);
  engine.setData('homeUnexpanded', result.wallSegments);
  return result;
}

function growYard(engine, side) {
  const st = activeCult();
  const back = isBackYard(st);
  const result = expandYard(st, engine.pc, side);
  if (!result.ok) {
    engine.toast(result.msg || 'You cannot expand right now.');
    return result;
  }
  engine.pushActivity(back
    ? `You expanded your yard for ${result.cost.toLocaleString()} iMG.`
    : `You expanded your street to the ${side} for ${result.cost.toLocaleString()} iMG.`);
  // home_add_expansion 2742-2744 / 2784-2787: the last one bought counts toward Landgrabber.
  if (result.maxed) engine.achievement(back ? 'max_expansions:yard' : 'max_expansions:street', 1);
  engine.updateHud();
  engine.save();
  // The yard grows on the left, so everything right of it moves over a segment.
  const shift = back || side === 'left' ? 150 : 0;
  engine.refreshHomeScene?.({ shift });
  return result;
}

/** The remove prompt's own words (ours). */
export const REMOVE_TEXT = Object.freeze({
  treeLost: (what) => `The ${what} growing in it will be lost.`,
});

/** A Patch cultivation's seedling or tree, by its plot (patches.js plotLabel: 'Seedling', 'Bean Tree'...), lower-cased; else null. */
function patchGrowing(engine, st, item) {
  if (cultivationDef(item?.protoClass)?.kind !== 'patch') return null;
  const key = soilKeyMap(st.items).get(item.id)?.[0];
  const plot = key ? engine.streetSlot?.('patches', yardTsid(st))?.plots?.[key] : null;
  if (plot?.stage !== 'seedling' && plot?.stage !== 'tree') return null;
  return plot.stage === 'seedling' ? 'seedling' : plotLabel(plot);
}

/**
 * verbs.remove on a proto: "Please Confirm!" / "Are you really sure you want to remove this
 * <name>?" with Yes and Nevermind (items/proto_crop_garden_large.js 66-79, every proto_*.js),
 * then the removal. A live one gives nothing back, so it is never one click (Live Help 2026-11-12);
 * a worn-out one gives back its materials (uncultivate, removeDropTable).
 */
function confirmRemove(engine, id = selected?.kind === 'cultivation' ? selected.id : null) {
  if (id == null) return false;
  const item = activeCult().items.find((row) => row.id === id);
  if (!item) return false;
  const label = cultivationDef(item.protoClass)?.label || 'thing';
  // A Patch with a seedling or a tree in it: what grows there goes with it (proto_patch.js remove ->
  // removeResource takes the patch and all on it; Glitch's prompt said nothing of it, ours says so).
  const growing = patchGrowing(engine, activeCult(), item);
  const lost = growing ? ` ${REMOVE_TEXT.treeLost(growing)}` : '';
  confirmDialog(engine, {
    title: 'Please Confirm!',
    kicker: label,
    beats: [{ text: `Are you really sure you want to remove this ${label}?${lost}`, response: 'Yes' }],
    yes: 'Yes',
    no: 'Nevermind',
    onYes: () => {
      if (activeCult().items.some((row) => row.id === id)) selected = { kind: 'cultivation', id };
      removeSelected(engine);
    },
  });
  engine.setData('homeRemove', `confirm:${id}`);
  return true;
}

function removeSelected(engine) {
  if (selected?.kind !== 'cultivation') return null;
  if (!inHouse() && towerItem(cult)?.id === selected.id) return towerBridge.removeTower(engine);
  const result = uncultivate(engine, selected.id);
  engine.refreshHomeScene?.();
  return result;
}

function placeAtPointer(engine, at) {
  if (!placing) return null;
  if (placing.kind === 'fixture') return placeFixture(engine, placing.id, at.x);
  if (placing.kind === 'furniture') {
    let result;
    const isDoor = placing.classTsid === DOOR_CLASS;
    // ARRANGE: the grid and guides (Nudgery II) move the spot asked for; a drop onto a piece of the same kind swaps.
    const arranged = arrangeFurnitureSpot(engine, at);
    at = arranged.spot;
    const arrangeStart = !isDoor ? captureArrange(engine, 'furniture') : null;
    const doorCheck = isDoor && !placing.moveId ? doorPlaceCheck(floors, { floor: houseFloorHere() ?? 0, tower: inTower() }) : { ok: true };
    // #960: at most four trophy cases stand in one home (js/trophy-case-styles.js MAX_CASES_PER_HOME).
    const capMsg = caseCapRefusal(homeRooms(), placing.classTsid, { moving: Boolean(placing.moveId) });
    // #1017 (#919 before it): a trophy let go on a trophy case goes in its next open slot (fillCase);
    // any other piece let go over a case lands as before, and is told only trophies go in.
    const onCase = caseAtDrop(placing.classTsid, at, placing.moveId || null, placing.upgradeId);
    const caseNote = onCase && !caseTakes(placing.classTsid) ? OLD_STORAGE_TEXT.onlyTrophies : '';
    if (onCase && !caseNote) {
      result = fillCase(engine, onCase, placing.classTsid, { moveId: placing.moveId || null, from: placing.from || null });
      if (result.ok) selected = null;
    } else if (!doorCheck.ok) {
      result = { ok: false, reason: doorCheck.reason, msg: doorCheck.msg };
    } else if (capMsg) {
      result = { ok: false, reason: 'case_cap', msg: capMsg };
    } else if (placing.moveId && arranged.swap) {
      result = swapCarriedFurniture(engine, arranged.swap);
      selected = { kind: 'furniture', id: placing.moveId };
      arrangeLast = `swap:${result.ok ? 'ok' : result.reason || 'no'}`;
    } else if (placing.moveId) {
      const was = placedItem(decor, placing.moveId);
      const fromX = was?.x;
      const fromY = was?.y;
      // #1189: a Camp Fire Pit goes out to the yard only with nothing set on it (its mantel and hearth are the room's).
      const outside = !isDoor && was && !isYardPiece(was) && at?.yard ? snapPlacement(decor, was.classTsid, at, was.id, indoorStyleOf(was))?.yard === true : false;
      const loaded = outside && roomStackRows(engine).some((row) => row?.on === placing.moveId && Number(row.count) > 0);
      // #634: a Door slides at its own y, and its end of the link between floors follows.
      result = loaded ? { ok: false, reason: 'not_empty', msg: YARD_PIECE_TEXT.notEmpty }
        : isDoor ? slideDoor(floors, decor, houseFloorHere() ?? 0, placing.moveId, at) : moveFurniture(decor, placing.moveId, at);
      // dropFromLocationOnTargetPlatform also_tsids: the stacks on a moved piece go with it.
      if (result.ok && Number.isFinite(fromX)) {
        const dx = placedItem(decor, placing.moveId).x - fromX;
        // #1185: and up or down with it (a piece onto another placement plat), so each stays on its own
        // shelf rather than the line nearest where it was (settleStacks).
        const dy = Number.isFinite(fromY) ? placedItem(decor, placing.moveId).y - fromY : 0;
        let carried = 0;
        for (const row of roomStackRows(engine)) {
          if (row.on !== placing.moveId || (!dx && !dy)) continue;
          row.x += dx;
          row.y += dy;
          carried += 1;
        }
        // Saved and redrawn now (SEATSELECT): settleRoomStacks finds them already on the piece and
        // moves nothing, so before this they stayed where they were drawn until the room reloaded.
        if (carried) engine.droppedItemsChanged?.();
        // #1074: an Icon or a Garden Gnome on it goes too.
        for (const t of dx ? placedThings(engine) : []) {
          if (t.row.on !== placing.moveId) continue;
          t.row.x += dx;
          t.moved(engine);
        }
      }
      selected = { kind: 'furniture', id: placing.moveId };
      if (result.ok && isDoor) setTimeout(() => engine.refreshHomeScene?.(), 0);
    } else {
      result = placeFurniture(decor, engine.inv, placing.classTsid, at, { from: placing.from || undefined, style: placing.style });
      if (result.ok && isDoor) {
        // onContainerChanged: a Door set down in the house opens Build a New Floor.
        noteDoorPlaced(floors, houseFloorHere() ?? 0, result.item.id);
        doorLast = `placed:${floors.pending?.floor}`;
        registerDoorJob(engine);
        engine.pushActivity("Click your Door to add a floor.");
        setTimeout(() => engine.refreshHomeScene?.(), 0);
      }
      if (result.ok) {
        selected = { kind: 'furniture', id: result.item.id };
        const placedName = pieceLabel(result.item, furnitureDef(placing.classTsid).label);
        engine.pushActivity(`You placed ${/^[aeiou]/i.test(placedName) ? 'an' : 'a'} ${placedName}.`);
        if (result.from === 'pack') engine.refreshPack();
      }
    }
    if (!result.ok && result.msg) engine.toast(result.msg);
    else if (result.ok && caseNote) engine.toast(caseNote, 2600);
    engine.playSound?.(result.ok ? 'ITEM_DROP' : 'CLICK_FAILURE', { volume: 0.45 });
    // ARRANGE: a piece moved (or swapped) is one move to undo; one placed from storage is not.
    if (result.ok && placing.moveId) commitArrange(engine, arrangeStart);
    // Make It Yours: a trophy into its case puts something away; a move; a piece set out from storage.
    if (result.ok) makeItYours(engine, onCase && !caseNote ? 'putAway' : placing.moveId ? 'moved' : result.from === 'storage' ? 'setOut' : '');
    placing = null;
    destroyGhost();
    renderFurniture(engine);
    renderBar(engine);
    engine.save();
    return result;
  }
  const st = activeCult();
  // ARRANGE: the grid and guides (Nudgery II) move it; a nudged one let go over another swaps with it.
  const rawRx = Math.round(at.x - homeStreetLayout(st).houseX);
  const arranged = arrangeCultivationRx(engine, st, rawRx);
  const rx = arranged.rx;
  const arrangeStart = placing.moveId ? captureArrange(engine, 'cultivation') : null;
  let result;
  if (placing.moveId && arranged.swap) {
    result = swapCultivations(st, placing.moveId, arranged.swap.id, engine.learnedSkills, { machines: yardMachinesFor(engine, st) });
    if (result.ok) engine.pushActivity(ARRANGE_TEXT.swapped(result.labels[0], result.labels[1]));
    arrangeLast = `swap:${result.ok ? 'ok' : result.reason || 'no'}`;
  } else if (placing.moveId) {
    result = nudgeCultivation(st, placing.moveId, rx, engine.learnedSkills, { machines: yardMachinesFor(engine, st) });
  } else {
    result = cultivate(st, engine.pc, placing.protoClass, rx, { machines: yardMachinesFor(engine, st) });
    if (result.ok) {
      engine.pushActivity(isBogCellar(st) ? BOG_APARTMENT_TEXT.cult.placed(result.label, result.cost) : isBalcony(st) ? BALCONY_CULT_TEXT.placed(result.label, result.cost) : `You imagined a ${result.label} into your yard for ${result.cost.toLocaleString()} iMG.`);
      if (cultivationDef(result.item.protoClass)?.kind === 'tower') towerApi.onCultivated(engine, result.item);
      engine.floatText?.(at.x, yardGroundY(st) - 120, `-${result.cost} iMG`, 0xb38cff);
    }
  }
  if (!result.ok) {
    engine.toast(result.msg || 'That does not fit there.');
    publish(engine);
    return result;
  }
  // #558: a thing bought or moved is set down with nothing selected, so the next Esc leaves the
  // mode, as the banner says. Glitch's purchaseIt and onMove (CultManager.as 706-743, 686-700)
  // end with picker_ui.setChoice(null) and stopCarry(), and nothing stays chosen.
  selected = null;
  placing = null;
  // ARRANGE: kept for undo.
  if (arrangeStart) commitArrange(engine, arrangeStart);
  destroyGhost();
  engine.updateHud();
  engine.save();
  publish(engine);
  engine.refreshHomeScene?.();
  return result;
}

// ---------------------------------------------------------------------------
// Ghost preview and pointer input
// ---------------------------------------------------------------------------

function destroyGhost() {
  if (scene?.ghost && !scene.ghost.destroyed) scene.ghost.destroy({ children: true });
  if (scene) scene.ghost = null;
  // #1189: nothing carried, nothing greyed (placeAtPointer and cancelCarry redraw the tray after this).
  trayYard = '';
  yardGhost = '';
  if (gameCanvas()?.dataset) delete gameCanvas().dataset.homeGhostYard;
  // QA (#1531): the style the carried piece's ghost wears.
  if (gameCanvas()?.dataset) delete gameCanvas().dataset.homeGhostWear;
  if (arrangeLive.lines.length || arrangeLive.swapId != null || arrangeLive.swapBox || arrangeLive.cultLine || scene?.arrangeGuides) {
    arrangeLive = { lines: [], swapId: null, swapBox: null, cultLine: null };
    if (scene?.arrangeGuides && !scene.arrangeGuides.destroyed) scene.arrangeGuides.destroy({ children: true });
    if (scene) scene.arrangeGuides = null;
  }
  clearCaseTarget();
  keyCarry = null;
  dimFixture(null, null, false);
}

/** Where a carried fixture's preview (and its mark on the ground) stands, world y. */
const FIXTURE_GHOST_Y = STREET_GROUND_Y + 4;

function makeGhost(engine) {
  destroyGhost();
  if (!scene || !placing) return;
  const { PIXI } = engine;
  const g = new PIXI.Container();
  g.zIndex = 95;
  if (placing.kind === 'furniture') {
    const def = furnitureDef(placing.classTsid);
    // #634: a carried Door between floors keeps its own art (up, down or building).
    const door = placing.moveId && def.classTsid === DOOR_CLASS && doorRole(floors, houseFloorHere() ?? -1, placing.moveId) ? placedItem(decor, placing.moveId) : null;
    // #1531: a moved piece is carried in the style it shows (a style Change Style previews on it too).
    const moved = placing.moveId && !door ? placedItem(decor, placing.moveId) : null;
    const wear = moved ? shownStyle(moved) : String(placing.upgradeId || '');
    if (door) {
      const spr = new PIXI.Sprite(textureFromUrl(doorArtUrl(door)));
      anchorBottomCentre(spr, 'deco');
      const art = pieceArt(DOOR_CLASS, doorUpgradeId(door));
      spr.width = art.w;
      spr.height = art.h;
      spr.alpha = 0.72;
      g.addChild(spr);
    } else ghostWear(g, def.classTsid, wear, { engine, slot: def.slot });
  } else if (placing.kind === 'fixture') {
    // The fixture's own frame over its footprint (the rock's is the sprite inside its box).
    const pad = new PIXI.Graphics();
    g.addChild(pad);
    g.pad = pad;
    g.half = MOVABLE_FIXTURES[placing.id].half;
    // As it stands: its size, the way it faces, its height over the ground.
    const live = fixtureTarget(engine, placing.id)?.sprite;
    const art = drawnCopy(PIXI, live);
    if (art) {
      art.x = 0;
      art.y = live.y - FIXTURE_GHOST_Y;
      g.addChild(art);
      g.art = art;
    }
  } else {
    const st = activeCult();
    const half = isBalcony(st) ? BALCONY_BED.spots[0].half : footprint(placing.protoClass);
    const pad = new PIXI.Graphics();
    g.addChild(pad);
    g.pad = pad;
    g.half = half;
    // CultCarryUI: the item's own art over its placement line.
    const art = new PIXI.Sprite(textureFromUrl(cultivationIcon(placing.protoClass)));
    standOnFeet(art);
    art.alpha = 0.85;
    const fit = () => {
      const w = art.texture?.width || 1;
      const h = art.texture?.height || 1;
      art.scale.set(Math.min(1.4, 96 / Math.max(w, h)));
    };
    fit();
    if (!isLoaded(art.texture?.source)) onLoaded(art.texture?.source, () => !art.destroyed && fit());
    art.y = -6;
    g.addChild(art);
    g.art = art;
    // The pin over it (cultivationPin): where it lands, seen over the tray when the ground is behind it.
    const pin = new PIXI.Graphics();
    g.addChild(pin);
    g.pin = pin;
  }
  engine.entityLayer.addChild(g);
  scene.ghost = g;
  updateGhost(engine);
}

/** How far over the carried art's top the pin's head stands (world px), and its head's size. */
export const CULTIVATION_PIN = Object.freeze({ rise: 26, head: 14, half: 9, least: 64 });

/**
 * Ours: a pin over a carried cultivation, its point down at the spot it lands (the pack marker's pale gold
 * where it fits, red where it won't). At 1352x802 the back yard's ground stands at the Cultivate tray's top edge (the camera
 * stops at the room's art, which ends a little under the ground), so a flat Patch or Dirt Pile and its
 * ground pad hid behind the tray while dragged (in Classic, whose tray is taller, the whole ground did); the pin stands
 * at least `least` px over the ground, and over the tray's edge when the ground is under it. Glitch
 * had its CultCarryUI box and placement pointers (CultManager.as 550-645) over a view the picker never
 * covered. PURE: `artH` is the art's drawn height, `hidden` how far the ground is under the tray's top edge
 * (world px, 0 or less when it shows); y up from the foot (negative), { top, head, stem, half }.
 */
export function cultivationPin(artH = 0, hidden = 0, { rise, head, half, least } = CULTIVATION_PIN) {
  // `hidden`: how far the ground is under the tray's top edge (world px; Classic's taller tray covers it whole).
  const top = -Math.max(least, Math.round((Number(artH) || 0) + 6 + rise), Math.round((Number(hidden) || 0) + head + 18));
  return { top, head, half, stem: Math.max(0, -top - head - 12) };
}

/** The tray's top edge in world y (the bottom of what the room shows over it), or null with no bar up. */
function trayEdgeY(engine) {
  const r = ui?.builder?.roomRect?.();
  if (!r || !canvasFrame(engine)) return null;
  return worldPoint(engine, { clientX: r.left, clientY: r.bottom }).y;
}

/**
 * #994 (G1136): where a moved piece was grabbed, as the offset from that point (world) to the piece's
 * own point (its foot, a ceiling piece's hanging point): HandOfDecorator.as 1280-1286 drag_offset_pt,
 * kept in x and y and added back to the mouse on every move (2171). `x0` is the room's world x (item
 * x and bounds are room x). Null when the point is not on the piece and was not a press on it.
 */
export function moveGrabOffset(item, bounds, at, x0 = 0, pressed = false, y0 = 0) {
  if (!item || !at || !Number.isFinite(at.x) || !Number.isFinite(at.y)) return null;
  const b = bounds;
  const rx = at.x - x0;
  const ry = at.y - y0;
  const on = b && rx >= b.x && rx <= b.x + b.w && ry >= b.y && ry <= b.y + b.h;
  if (!pressed && !on) return null;
  return { dx: item.x - rx, dy: item.y - ry };
}

/** A world point moved by a grab offset (moveGrabOffset; none: the point itself). */
export function grabbedPoint(p, grab) {
  if (!grab || (!grab.dx && !grab.dy)) return p;
  return { ...p, x: p.x + (grab.dx || 0), y: p.y + (grab.dy || 0) };
}

/** The pointer as the carried piece's foot: offset by where a moved piece was grabbed (beginMove). */
function grabbed(p) {
  return grabbedPoint(p, placing ? { dx: placing.grabDx, dy: placing.grabDy } : null);
}

/** Where what you carry is now (world x, y): the keys' point, the pointer, or at your feet (a moved floor piece keeps its plat). */
function carryAt(engine) {
  if (carryBy === 'keys' && keyCarry) return keyCarry;
  if (carryBy !== 'avatar' && pointer.inside) return grabbed(pointer);
  const moved = placing?.kind === 'furniture' && placing.moveId ? placedItem(decor, placing.moveId) : null;
  return { x: engine.player?.x ?? 400, y: moved?.slot === 'floor' ? moved.y + roomY0() : (inBogApartment() ? (engine.player?.y ?? GROUND_Y) : GROUND_Y - 120) };
}

/** #1189: the refusal words while the ghost is over the yard and can't go there ('' otherwise). */
let yardGhost = '';

/**
 * #1531: the style a carried piece's ghost wears, so it looks as it will once let go. `own` is its own
 * style, `preview` the one Change Style previews on it (null with none: upgradePreview, which furnitureView
 * draws), and over the yard (#1189) its yard style, or the preview when that style may stand outdoors
 * (`previewOutdoors`). Only what is drawn: the move keeps the row's own upgradeId (moveFurniture). PURE.
 */
export function carriedStyle({ own = '', preview = null, yard = false, yardStyle = '', previewOutdoors = false } = {}) {
  if (yard) return String(preview != null && previewOutdoors ? preview : yardStyle ?? '');
  return String(preview ?? own ?? '');
}

/**
 * PURE: the row a carried piece's preview is drawn from: the piece as it is placed (which way it faces, its
 * angle, tilt, light, what it holds, its plate), or a new one as placeFurniture sets it down, in style `wear`.
 * `at`: where it would land ({ slot, side, on }). It keeps no id: the preview is not that piece.
 */
export function carriedRow({ classTsid, moved = null, wear = '', slot = 'floor', at = null } = {}) {
  const row = { x: 0, y: 0, ...(moved || { classTsid, slot, facingRight: true }), id: null, upgradeId: String(wear || ''), on: at ? at.on ?? null : moved?.on ?? null };
  if (at?.slot) row.slot = at.slot;
  if (at) {
    if (at.side) row.side = at.side;
    else delete row.side;
    // #1881: a crest's slant follows the height it would hang at.
    if (at.side && Number.isFinite(at.y)) row.hangY = at.y;
  }
  return row;
}

/**
 * #1189: the carried piece's ghost in the style it would wear where it is (its own, or its yard style), drawn as the
 * placed piece is (furnitureView), so it faces, leans, lights and shows what it holds as it will once let go.
 */
function ghostWear(g, classTsid, upgradeId, { engine, slot = null, at = null } = {}) {
  if (!g || g.destroyed) return;
  const style = String(upgradeId || '');
  const key = `${style}|${at?.slot || ''}|${at?.side ? `${at.side}${Math.round((Number(at.y) || 0) / 4)}` : ''}|${at?.on != null ? 1 : 0}`;
  if (g.wearKey === key && g.view && !g.view.destroyed) return;
  g.wearKey = key;
  g.wear = style;
  const moved = placing?.moveId ? placedItem(decor, placing.moveId) : null;
  const row = carriedRow({ classTsid, moved, wear: style, slot: slot || furnitureDef(classTsid)?.slot, at });
  if (g.view && !g.view.destroyed) g.view.destroy?.({ children: true });
  const view = furnitureView(engine.PIXI, row);
  view.x -= row.x;
  view.y -= row.y;
  // The preview lights nothing: the room's light map is the placed pieces'.
  view.homeLight = null;
  view.alpha = 0.72;
  view.eventMode = 'none';
  g.addChildAt(view, 0);
  g.view = view;
  // #1017: the art, kept to fit it to a trophy case's slot while it is over one (updateGhost).
  g.spr = view.art;
}

function updateGhost(engine) {
  const g = scene?.ghost;
  if (!g || !placing) return;
  const at = carryAt(engine);
  g.alpha = drag?.over === 'tray' ? 0.3 : 1;
  if (placing.kind === 'furniture') {
    const moved = placing.moveId ? placedItem(decor, placing.moveId) : null;
    // Furniture lives in room x; the room starts at the back yard's edge.
    const asked = moved?.classTsid === DOOR_CLASS ? doorMoveAt(moved, toRoom(at)) : toRoom(at);
    // ARRANGE: the grid and guides (Nudgery II) move the spot; over a piece of the same kind, a drop swaps.
    const arranged = arrangeFurnitureSpot(engine, asked);
    const spot = arranged.spot;
    arrangeLive = { lines: arranged.lines, swapId: arranged.swap?.id ?? null, swapBox: null, cultLine: null };
    drawArrangeLive(engine);
    // #1189: snapped in the piece's own style (one out in the yard wears its yard style).
    const own = moved ? indoorStyleOf(moved) : placing.upgradeId || '';
    const snap = arranged.swap ? { x: arranged.swap.x, y: arranged.swap.y } : snapPlacement(decor, placing.classTsid, spot, placing.moveId || null, own);
    if (moved?.classTsid === DOOR_CLASS) snap.y = moved.y;
    g.x = snap.x + roomX0();
    g.y = snap.y + roomY0();
    g.ok = !snap.yardRefused;
    // #1189: over the yard the ghost wears what it would wear there (a Fireplace its Camp Fire Pit), and one
    // that can't go out is shown faded, its reason by the pointer (dragYardTip); the tray greys the rest.
    // #1531: and while Change Style previews a style on it, the ghost wears that (as the piece does once let go).
    const preview = previewedStyle(moved);
    if (moved?.classTsid !== DOOR_CLASS) {
      ghostWear(g, placing.classTsid, carriedStyle({
        own,
        preview,
        yard: Boolean(snap.yard),
        yardStyle: snap.upgradeId,
        previewOutdoors: preview != null && outdoorStyle(placing.classTsid, preview),
        // I644: a carried Light Switch wears the plate it would wear there, slanted over a side wall (snap.side).
      }), { engine, at: snap });
    }
    if (snap.yardRefused) g.alpha = 0.4;
    engine.setData?.('homeGhostWear', String(g.wear ?? placing.upgradeId ?? ''));
    yardGhost = snap.yardRefused ? yardRefusalText(snap.yardRefused) : '';
    setTrayYard(engine, snap.yardRefused === 'full' ? 'full' : snap.yard || snap.yardRefused ? 'over' : '');
    engine.setData?.('homeGhostYard', snap.yard ? `yard:${snap.upgradeId || ''}` : snap.yardRefused ? `refused:${snap.yardRefused}` : '');
    // #1017: a trophy over a trophy case lights the case, and shows in the slot it would take.
    const onCase = caseTakes(placing.classTsid) ? caseAtDrop(placing.classTsid, spot, placing.moveId || null, placing.upgradeId) : null;
    const plan = onCase ? caseDropPlan(onCase, placing.classTsid, { decorating: mode === 'decorate' }) : null;
    drawCaseTarget(engine, onCase, plan, placing.classTsid);
    if (g.view && caseTakes(placing.classTsid)) g.view.scale.set(1);
    if (plan?.ok) {
      const b = furnitureBounds(onCase);
      const spotOn = caseTrophySpot(b.w, plan.slot);
      g.x = Math.round(onCase.x + spotOn.dx + roomX0());
      g.y = Math.round(b.y + spotOn.footBelowTop + roomY0());
      // At the size the case shows its trophies (CASE_ICON, home-storage-feature drawCaseTrophies).
      if (g.spr) {
        const tw = g.spr.texture?.width || CASE_DROP_RISE;
        const th = g.spr.texture?.height || CASE_DROP_RISE;
        g.view?.scale.set(Math.min(CASE_DROP_RISE / tw, CASE_DROP_RISE / th) / (Math.abs(g.spr.scale.y) || 1));
      }
    }
    return;
  }
  if (placing.kind === 'fixture') {
    const x = Math.round(at.x);
    const ok = fixtureCheck(placing.id, x).ok;
    g.ok = ok;
    g.x = x;
    g.y = FIXTURE_GHOST_Y;
    g.pad.clear();
    g.pad.roundRect(-g.half, -14, g.half * 2, 20, 10).fill({ color: ok ? 0x7cc35a : 0xe0574a, alpha: 0.35 });
    g.pad.roundRect(-g.half, -14, g.half * 2, 20, 10).stroke({ width: 2, color: ok ? 0x7cc35a : 0xe0574a, alpha: 0.95 });
    if (g.art) g.art.alpha = ok ? 0.9 : 0.45;
    return;
  }
  const st = activeCult();
  // ARRANGE: the grid and guides (Nudgery II); a nudged one over another shows the swap, red where it won't fit.
  const rawRx = Math.round(at.x - homeStreetLayout(st).houseX);
  const arranged = arrangeCultivationRx(engine, st, rawRx);
  const rx = arranged.swap ? arranged.swap.rx : arranged.rx;
  arrangeLive = { lines: [], swapId: arranged.swap?.id ?? null, swapBox: null, cultLine: arranged.line };
  const fit = arranged.swap ? cultivationSwapFits(engine, st, arranged.swap) : placementCheck(st, placing.protoClass, rx, placing.moveId || null, { machines: yardMachinesFor(engine, st) });
  if (arranged.swap) {
    const half = isBalcony(st) ? BALCONY_BED.spots[0].half : footprint(arranged.swap.protoClass);
    arrangeLive.swapBox = { x: cultivationWorldX(arranged.swap, st) - half, y: itemGroundY(st, arranged.swap) - 120, w: half * 2, h: 132 };
  }
  drawArrangeLive(engine);
  const ok = fit.ok;
  g.ok = ok;
  // The balcony: what you carry shows in the middle of the free spot it would go in (or the spot it would swap with).
  g.x = Number.isFinite(fit.spotX) ? fit.spotX + homeStreetLayout(st).houseX : rx + homeStreetLayout(st).houseX;
  g.y = Number.isFinite(fit.spotX) ? itemGroundY(st, { rx: fit.spotX }) : arranged.swap ? itemGroundY(st, arranged.swap) : yardGroundY(st);
  const edge = trayEdgeY(engine);
  const pin = cultivationPin(g.art?.height || 0, edge == null ? 0 : g.y - edge);
  // The pack marker's pale gold where it fits (drawPackMarker), red where not; a dark rim for the grass.
  const pinColor = ok ? 0xfff1b0 : 0xe0574a;
  g.pin?.clear();
  g.pin?.rect(-1.5, pin.top + pin.head, 3, pin.stem).fill({ color: pinColor, alpha: 0.9 });
  g.pin?.poly([-pin.half, pin.top, pin.half, pin.top, 0, pin.top + pin.head]).fill({ color: pinColor, alpha: 1 }).stroke({ width: 2, color: 0x4a3218, alpha: 0.85 });
  // QA: the carried cultivation's foot (world x, y), whether it fits there, and the pin's top (world y).
  engine.setData('homeGhostAt', `${Math.round(g.x)},${Math.round(g.y)},${ok ? 'ok' : 'no'},${Math.round(g.y + pin.top)}`);
  g.pad.clear();
  g.pad.roundRect(-g.half, -10, g.half * 2, 20, 10).fill({ color: ok ? 0x7cc35a : 0xe0574a, alpha: 0.35 });
  g.pad.roundRect(-g.half, -10, g.half * 2, 20, 10).stroke({ width: 2, color: ok ? 0x7cc35a : 0xe0574a, alpha: 0.95 });
  if (g.art) g.art.alpha = ok ? 0.9 : 0.45;
}

/** The game canvas's rect and its css px per view px. */
function canvasFrame(engine) {
  const canvas = gameCanvas();
  const rect = canvas?.getBoundingClientRect?.();
  if (!rect?.width) return null;
  return { rect, k: (engine.camera?.w || 960) / rect.width };
}

function worldPoint(engine, event) {
  const f = canvasFrame(engine);
  if (!f) return { x: pointer.x, y: pointer.y };
  // CSS px per view px: the view follows the window (g458).
  const sx = (event.clientX - f.rect.left) * f.k;
  const sy = (event.clientY - f.rect.top) * f.k;
  const p = engine.entityLayer.toLocal(new engine.PIXI.Point(sx, sy));
  return { x: p.x, y: p.y };
}

/** A world point (entity layer) as a client point. */
function clientPoint(engine, x, y) {
  const f = canvasFrame(engine);
  if (!f) return null;
  const g = engine.entityLayer.toGlobal(new engine.PIXI.Point(x, y));
  return { x: f.rect.left + g.x / f.k, y: f.rect.top + g.y / f.k };
}

function overCanvas(e) {
  const canvas = gameCanvas();
  if (!canvas) return false;
  const r = canvas.getBoundingClientRect();
  return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
}

function furnitureAt(point, filter = null) {
  // Front-most first: the ceiling pieces over the avatars, then the rest from the top down.
  const top = renderOrder(decor).reverse();
  const order = [...top.filter(furnitureDrawsInFront), ...top.filter((item) => !furnitureDrawsInFront(item))];
  const under = order.filter((item) => {
    if (filter && !filter(item)) return false;
    const b = furnitureBounds(item);
    return point.x >= b.x && point.x <= b.x + b.w && point.y >= b.y && point.y <= b.y + b.h;
  });
  // R56 (#752): where pieces overlap, the front one whose art is solid under the pointer, as the
  // pointer's pick everywhere (js/pick.js, Glitch's LocationRenderer.as getMostLikelyItemstackFromList).
  const layer = scene?.furnitureLayer;
  if (under.length < 2 || !layer?.toGlobal) return under[0] || null;
  const views = scene.furnitureViews;
  return pickFront(under, layer.toGlobal({ x: point.x, y: point.y }), (item) => views?.get(item.id)?.art || null);
}

// ---------------------------------------------------------------------------
// BUILDER: carrying, dragging, the keys (client HandOfDecorator, CultManager)
// ---------------------------------------------------------------------------

let drag = null; // { source: 'tray'|'room', id?, over: 'room'|'tray'|null }
let carryBy = 'pointer'; // what moves the thing you carry: 'pointer' | 'keys' | 'avatar'
let keyCarry = null; // the keys' point while carrying with them (world)
let trayFilter = 'all';
/** Ticket 53: the Walls / Floors / Ceilings tabs' chosen category ('all' or a category name). */
const swatchFilter = { wall: 'all', floor: 'all', ceiling: 'all' };
let hoverId = null;
let popModel = null;
let packDrag = null; // { classTsid, count, furniture }
let lastClient = null; // the pointer's last client point while dragging
let edgeSince = 0;
const heldPan = new Set();
let heldFast = false;

/** Stop carrying anything (Esc, or a drop that went nowhere). */
function cancelCarry(engine) {
  // #1074: a thing carried (an Icon, a Garden Gnome) stays where it was.
  if (drag?.source === 'thing') endThingDrag(engine, null, true);
  if (drag?.source === 'builtin') endBuiltinDrag(engine, null, true);
  const wasMove = placing?.moveId;
  placing = null;
  drag = null;
  showWorldDropTip('');
  carryBy = 'pointer';
  destroyGhost();
  ui?.builder?.tray?.classList.remove('is-drop-target');
  if ((mode === 'decorate' || !mode) && wasMove) renderFurniture(engine);
  renderBar(engine);
  publish(engine);
}

/** Carry with the keys: the ghost starts on `item` (a Move) or mid-view, and the Place button takes focus. */
function carryWithKeys(engine, item = null) {
  if (!placing || placing.kind !== 'furniture') return;
  carryBy = 'keys';
  const view = engine.camera;
  keyCarry = item
    ? { x: item.x + roomX0(), y: item.slot === 'ceiling' || item.slot === 'floor' ? item.y : item.y - 40 }
    : { x: Math.round((view?.x || 0) + (view?.w || 960) / 2), y: furnitureDef(placing.classTsid)?.slot === 'wall' ? INTERIOR.wallTop + 160 : INTERIOR.floorY - 40 };
  updateGhost(engine);
  syncFloating(engine, true);
  ui?.builder?.place?.focus?.({ preventScroll: true });
}

/** A tray tile dragged out: start carrying it with the pointer. */
function startTrayDrag(engine, e, begin) {
  begin();
  if (!placing) return;
  drag = { source: 'tray', over: null };
  carryBy = 'pointer';
  moveDrag(engine, e);
}

function moveDrag(engine, e) {
  if (!drag || !e) return;
  freeHand = Boolean(e.altKey);
  lastClient = { x: e.clientX, y: e.clientY };
  const overTray = Boolean(ui?.builder?.trayHit(e.clientX, e.clientY));
  drag.over = overTray ? 'tray' : overCanvas(e) ? 'room' : null;
  // DecoratorBagUI: a placed piece dragged back over the bag is put away there.
  const dropping = drag.source === 'room' && placing?.kind === 'furniture' && overTray;
  const tray = ui?.builder?.tray;
  if (tray && tray.classList.contains('is-drop-target') !== dropping) {
    tray.classList.toggle('is-drop-target', dropping);
    const note = tray.querySelector('.hb-tray-note');
    if (note) {
      if (dropping) note.dataset.was = note.textContent;
      note.textContent = dropping ? BUILDER_TEXT.dropToPickUp : note.dataset.was || '';
    }
  }
  if (drag.over === 'room') pointer = { ...worldPoint(engine, e), inside: true };
  updateGhost(engine);
  syncFloating(engine);
  dragFitTip(e, engine);
  engine.setData('homeDrag', `${drag.source}:${placing?.classTsid || placing?.protoClass || ''}:${drag.over || ''}`);
}

/**
 * Ours: a cultivation dragged over ground it can't go on says why by the pointer (placementCheck's words:
 * too close to another, the way into the house, the yard's end), as a pack stack's refused drop does
 * (world-drop-feature.js showWorldDropTip); the ghost turns red there. Glitch carried it at your feet and
 * showed only the red carry UI (CultCarryUI.as bad()). Hidden over the tray, on good ground and after the drag.
 */
function dragFitTip(e, engine) {
  // #1189: a piece that can't go out to the yard says why by the pointer ("That stays indoors.", the yard's allowance).
  if (drag && e && placing?.kind === 'furniture' && drag.over === 'room') return showWorldDropTip(yardGhost, true, e.clientX, e.clientY);
  if (!drag || !e || placing?.kind !== 'cultivation' || drag.over !== 'room') return showWorldDropTip('');
  const st = activeCult();
  const rawRx = Math.round(pointer.x - homeStreetLayout(st).houseX);
  const arranged = arrangeCultivationRx(engine, st, rawRx);
  const fit = arranged.swap
    ? cultivationSwapFits(engine, st, arranged.swap)
    : placementCheck(st, placing.protoClass, arranged.rx, placing.moveId || null, { machines: yardMachinesFor(engine, st) });
  showWorldDropTip(arranged.swap && fit.ok ? '' : fit.ok ? '' : fit.msg || '', true, e.clientX, e.clientY);
}

function endDrag(engine, e, { cancelled = false, overTray = false } = {}) {
  if (!drag) return;
  const was = drag;
  if (e) moveDrag(engine, e);
  drag = null;
  showWorldDropTip('');
  lastClient = null;
  edgeSince = 0;
  ui?.builder?.tray?.classList.remove('is-drop-target');
  engine.setData('homeDrag', '');
  if (cancelled || !placing) return cancelCarry(engine);
  if (overTray || was.over === 'tray') {
    if (was.source === 'room' && placing.kind === 'furniture' && placing.moveId) {
      // dropFurnitureFromLocationInFurnitureBag: back into storage, by furniture_pickup's rules.
      const id = placing.moveId;
      placing = null;
      destroyGhost();
      selected = { kind: 'furniture', id };
      const res = runFurnitureAction(engine, 'pickup');
      engine.setData('homeDropLast', res?.ok ? `stored:${id}` : `refused:${res?.reason || ''}`);
      return res;
    }
    return cancelCarry(engine);
  }
  if (was.over !== 'room') return cancelCarry(engine);
  const res = placeAtPointer(engine, placing.kind === 'furniture' ? toRoom(grabbed(pointer)) : pointer);
  engine.setData('homeDropLast', res?.ok ? 'placed' : `refused:${res?.reason || ''}`);
  // Outside Decorate nothing stays selected: there is no bar to act on it.
  if (was.loose) {
    selected = null;
    renderFurniture(engine);
  }
  return res;
}

// --- your furniture outside Decorate (register G369, HandOfDecorator.as locDragStartHandler 551-558)

/** A finger holds this long before a piece lifts, so a slide or a tap never moves it (game.js setupPackDrops). */
const LOOSE_HOLD_MS = 350;
const LOOSE_HINT = 'Drag your furniture to move it (cabinets and display boxes move in Decorate). Click a light to dim it, or right-click a piece to change its style.';
let looseHintShown = false;
let pieceMenu = null;
let pieceMenuEcho = 0;

/** The room is yours and nothing else has the pointer: Decorate's rules for a press, without Decorate. */
function looseRoom(engine) {
  if (mode || !scene || scene.room !== 'interior' || scene.construction) return false;
  const ctx = engine.homeContext?.();
  return Boolean(ctx?.inHome && ctx.owned && !placing && !upgradePickerOpen() && !engine.busy?.({ ignoreHome: true }));
}

/** Whether a click target here is this piece itself: a Door's way up, a cabinet or a box. */
function targetIsPiece(target, item) {
  const st = target?.state;
  return Boolean(st) && (st.doorId === item.id || Number(st.uid) === Number(item.id));
}

/** The piece a press or a hover here is on, unless something in front of it takes the click. */
function looseItemAt(engine, p) {
  if (stackAt(engine, p)) return null;
  // #1356 / #1448 (I500): "Quiet finished decor" suppresses loose gold hover outlines and grab-cursor across ALL placed pieces outside Decorate mode.
  if (!mode && decor?.quietDecor) return null;
  // #1415 (I518): opt-in foreground decor is click-through outside Decorate mode when non-functional (seats & lamps stay interactive via their own hit boxes).
  const filter = !mode
    ? (item) => {
        if (item?.fg === true && !isFunctionalDecor(item)) return false;
        return true;
      }
    : null;
  const item = furnitureAt(toRoom(p), filter);
  if (!item) return null;
  const front = engine.interactableAt?.(p.x, p.y);
  return !front || targetIsPiece(front, item) ? item : null;
}

/** The piece's verb for its style, or null: upgrade or change style, off while it is for sale (furniture_*.js 264, 334). */
function pieceStyleRow(engine, item) {
  // #1189 / #1334: outdoor pieces with multiple outdoor styles can restyle in place; single-style ones must be brought inside.
  if (isYardPiece(item) && !canStyleOutdoors(item)) return null;
  const verb = upgradeVerb(item);
  if (!verb) return null;
  const sale = houseFloorHere() === 0 || (inTower() && !scene?.construction) ? engine.query?.('furnitureSaleLock', decor, item.id, engine) : null;
  const held = crestLock(item);
  const locked = held || (typeof sale === 'string' && sale);
  return { id: verb.id, label: verb.label, tip: verb.tooltip, disabled: Boolean(locked), reason: held || (locked ? UPGRADE_TEXT.forSale : '') };
}

/** The little menu on a piece with no menu of its own. False when it has no style or light to change. */
function openPieceMenu(engine, item, at) {
  if (!mode && decor?.quietDecor && !isFunctionalDecor(item)) return false;
  const style = pieceStyleRow(engine, item);
  // #1881: Put in Icon on a Giant's Wall Crest (giant-icons-feature).
  const crest = engine.query?.('crestMenuRows', item, engine) || [];
  const rows = [...crest, ...(style ? [style] : []), ...pieceLightRows(engine, item), ...pieceYardRows(engine, item)];
  if (!rows.length || typeof document === 'undefined') return false;
  pieceMenuEcho = Date.now() + ECHO_MS;
  return homePieceMenu(engine).open({
    title: pieceLabel(item, furnitureDef(item.classTsid).label),
    rows,
    at,
    owner: `home-piece:${item.id}`,
    onPick: (id) => {
      if (crest.some((row) => row.id === id)) return engine.query?.('crestMenuPick', item, id, engine);
      if (id === LIGHT_VERB) return openLightPicker(engine, item.id, { at });
      if (id === LIGHT_TOGGLE_VERB) return toggleLightFor(engine, item.id);
      if (id === UNDER_LIGHT_VERB) return toggleUnderLightFor(engine, item.id);
      if (id === FIRE_VERB) return toggleFireFor(engine, item.id);
      if (id === YARD_VERB) return carryYardPiece(engine, item.id, !isYardPiece(item));
      return openUpgradeFor(engine, item.id);
    },
  });
}

function homePieceMenu(engine) {
  pieceMenu ||= createContextMenu({ doc: document, host: document.getElementById('game-root'), id: 'home-piece-menu', className: 'world-ctx-menu', setData: (k, v) => engine.setData(k, v) });
  return pieceMenu;
}

// --- light switches (#1152, ours: js/home-lights.js; I412 dimmer and off, I419 the room, I413 under-shelf)

const LIGHT_VERB = 'home_light';
/** #1539: Flip a Light Switch outside Decorate. */
const SWITCH_FLIP_VERB = 'home_switch_flip';
/** #1356 (I500): direct Turn On / Turn Off toggle on placed lamps outside and inside Decorate mode. */
const LIGHT_TOGGLE_VERB = 'home_light_toggle';
const UNDER_LIGHT_VERB = 'home_under_light';
/** #1173 (ours, js/home-fireplace.js): Light the fire / Put out the fire on a Fireplace. */
const FIRE_VERB = 'home_fire';
/** #1189 (ours, js/home-campfire.js): Carry out to the yard / Bring inside on a Camp Fire Pit. */
const YARD_VERB = 'home_yard_piece';

function yardPlaceKind() {
  return inBogApartment() ? 'cellar' : inTreehouse() ? 'treehouse' : 'back';
}

/**
 * #1189: the piece's yard row for its menu (owner only, in a room with a yard): Carry to the back yard /
 * Carry to the root cellar / Carry out to the yard for a piece that may stand outdoors (greyed with the
 * reason when the yard is full: R85), Bring inside for one out there.
 */
function pieceYardRows(engine, item) {
  if (!item || !furnitureYard() || !mayTendLightsHere(engine)) return [];
  const copy = yardPlaceText(yardPlaceKind());
  if (isYardPiece(item)) return [{ id: YARD_VERB, label: copy.bringIn, tip: copy.bringInTip }];
  const why = yardRefusal(decor.placed, item.classTsid, item.upgradeId, item.id);
  if (why === 'indoor') return [];
  return [{ id: YARD_VERB, label: copy.carryOut, tip: copy.carryOutTip, ...(why ? { disabled: true, reason: yardRefusalText(why) } : {}) }];
}

/**
 * #1189: carry an outdoor-ready piece out to the yard/cellar (`out` true) or bring it inside (false). Out it
 * goes under your feet when you stand in the yard, else at the yard's end nearest the room; in, to the room's
 * left end. Owner only, and only with nothing resting on it; the room is drawn again, a clear toast says where
 * it moved when off-screen, and the home is saved.
 */
function carryYardPiece(engine, id, out = true) {
  const item = placedItem(decor, id);
  const yard = furnitureYard();
  if (!item || !yard) return { ok: false, reason: 'none' };
  if (!mayTendLightsHere(engine)) return { ok: false, reason: 'owner', msg: YARD_PIECE_TEXT.ownerOnly };
  if (out && !goesOutdoors(item.classTsid, item.upgradeId)) {
    engine.toast?.(YARD_PIECE_TEXT.staysIndoors);
    return { ok: false, reason: 'indoor', msg: YARD_PIECE_TEXT.staysIndoors };
  }
  if (out && yardPieceCount(decor.placed) >= YARD_MAX_PIECES) {
    engine.toast?.(YARD_PIECE_TEXT.yardFull);
    return { ok: false, reason: 'full', msg: YARD_PIECE_TEXT.yardFull };
  }
  if (Boolean(out) === isYardPiece(item)) return { ok: true, changed: false };
  if (out && roomStackRows(engine).some((row) => row?.on === id && Number(row.count) > 0)) {
    engine.toast?.(YARD_PIECE_TEXT.notEmpty);
    return { ok: false, reason: 'not_empty', msg: YARD_PIECE_TEXT.notEmpty };
  }
  const half = Math.ceil(furnitureSize(item.classTsid, item.upgradeId).w / 2);
  const me = engine.player ? engine.player.x - roomX0() : null;
  const meY = engine.player?.y != null ? engine.player.y - roomY0() : null;
  const meInYard = me != null && overYard(yard, me, meY);
  const x = out
    ? yardX(yard, meInYard ? me : yard.right, half)
    : (me != null && !meInYard ? me : -Infinity);
  const res = moveFurniture(decor, id, out ? { x, y: yard.y, yard } : { x });
  if (!res.ok) {
    if (res.msg) engine.toast?.(res.msg);
    return res;
  }
  const copy = yardPlaceText(yardPlaceKind());
  const name = pieceLabel(item, furnitureDef(item.classTsid).label);
  engine.playSound?.('ITEM_DROP', { volume: 0.45 });
  engine.pushActivity?.(out ? copy.outLine(name) : copy.inLine(name));
  engine.toast?.(out ? copy.outToast(name, meInYard) : copy.inToast(name, meInYard), 4500);
  if (selected?.kind === 'furniture' && selected.id === id) selected = null;
  renderFurniture(engine);
  if (mode) renderBar(engine);
  engine.setData?.('homeYardPieceLast', `${out ? 'out' : 'in'}:${id}:${item.x}`);
  engine.save?.();
  return { ok: true, changed: true, yard: isYardPiece(item), x: item.x, y: item.y };
}

/** Whether this player may change the lights in the room on show: Decorate (its own gate), or their own home. */
function mayTendLightsHere(engine) {
  if (!scene || scene.room !== 'interior') return false;
  return mode === 'decorate' || mayTendLights(engine.homeContext?.());
}

/** The piece's light rows for its menu (owner only): Fire (fireplaces), Turn On/Off (lamps), Brightness (dimmer), and under-shelf switch. */
function pieceLightRows(engine, item) {
  if (!item || !mayTendLightsHere(engine)) return [];
  const rows = [];
  // #1173: a Fireplace's fire first (lit or out), then its glow's dimmer.
  const fire = fireVerb(item);
  if (fire) rows.push({ id: FIRE_VERB, label: fire.label, tip: fire.tip });
  // #1356 (I500): direct Turn Off / Turn On toggle on all non-fireplace lamps (floor, table, wall, ceiling, lanterns).
  if (isLampFurniture(item)) {
    const lit = pieceLightLevel(item) > 0;
    rows.push({
      id: LIGHT_TOGGLE_VERB,
      label: lit ? LIGHT_TEXT.turnOff : LIGHT_TEXT.turnOn,
      tip: lit ? LIGHT_TEXT.turnOffTip : LIGHT_TEXT.turnOnTip,
    });
  }
  if (ownLightOf(item) || hasUnderLight(item)) rows.push({ id: LIGHT_VERB, label: LIGHT_TEXT.verb, tip: LIGHT_TEXT.verbTip, focusBack: false });
  if (canUnderLight(item.classTsid)) {
    rows.push(hasUnderLight(item)
      ? { id: UNDER_LIGHT_VERB, label: LIGHT_TEXT.removeUnder, tip: LIGHT_TEXT.removeUnderTip }
      : { id: UNDER_LIGHT_VERB, label: LIGHT_TEXT.addUnder, tip: LIGHT_TEXT.addUnderTip });
  }
  return rows;
}

/** The picker: Full, Bright, Soft, Low, Off (the piece's own as the choice), then the room's switch. At `at` (client px) or beside `anchor`. */
function openLightPicker(engine, id, { at = null, anchor = null, keys = false } = {}) {
  const item = placedItem(decor, id);
  if (!item || typeof document === 'undefined') return false;
  if (!mayTendLightsHere(engine)) {
    engine.toast?.(LIGHT_TEXT.ownerOnly);
    return false;
  }
  pieceMenuEcho = Date.now() + ECHO_MS;
  const where = at || anchor ? { at, anchor } : { anchor: pieceClientRect(engine, id) };
  return homePieceMenu(engine).open({
    title: `${LIGHT_TEXT.pickerTitle}: ${pieceLabel(item, furnitureDef(item.classTsid).label)}`,
    rows: lightPickerRows(item, decor.placed, bogBuiltInLights()),
    ...where,
    keys,
    owner: `home-light:${item.id}`,
    data: { homeLightPicker: String(item.id) },
    onPick: (rowId) => {
      if (rowId === 'room:off' || rowId === 'room:on') return setRoomLightsFor(engine, rowId === 'room:on');
      if (rowId === 'room:only') return onlyThisLightFor(engine, id);
      const level = pickedLevel(rowId);
      if (level != null) setLightFor(engine, id, level);
      return true;
    },
  });
}

/** After a light changes: the room drawn again and the home saved. */
function lightsChanged(engine, what) {
  renderFurniture(engine);
  if (mode) renderBar(engine);
  engine.setData?.('homeLightLast', what);
  engine.save?.();
}

/** A piece's dimmer (0 Off .. 1 Full). Owner only. */
function setLightFor(engine, id, level) {
  const item = placedItem(decor, id);
  if (!item || !(ownLightOf(item) || hasUnderLight(item))) return { ok: false, reason: 'none' };
  if (!mayTendLightsHere(engine)) return { ok: false, reason: 'owner', msg: LIGHT_TEXT.ownerOnly };
  setPieceLight(item, level);
  lightsChanged(engine, `light:${id}:${pieceLightLevel(item)}`);
  return { ok: true, level: pieceLightLevel(item) };
}

/** #1539: Only this one: every other light in the room off, this one on. Owner only. */
function onlyThisLightFor(engine, id) {
  const item = placedItem(decor, id);
  if (!item || !(ownLightOf(item) || hasUnderLight(item))) return { ok: false, reason: 'none' };
  if (!mayTendLightsHere(engine)) return { ok: false, reason: 'owner', msg: LIGHT_TEXT.ownerOnly };
  const changed = onlyThisLight(decor.placed, item) + setBogBuiltInLights(false);
  if (changed) engine.playSound?.('CLICK_SUCCESS', { volume: 0.4 });
  lightsChanged(engine, `only:${id}:${changed}`);
  return { ok: true, changed };
}

/** #1539: flip a Light Switch (any wired light on: all off; all off: all on at Full). Owner only. */
function flipSwitchFor(engine, id) {
  const sw = placedItem(decor, id);
  if (!isLightSwitch(sw)) return { ok: false, reason: 'none' };
  if (!mayTendLightsHere(engine)) {
    engine.toast?.(LIGHT_TEXT.ownerOnly);
    return { ok: false, reason: 'owner', msg: LIGHT_TEXT.ownerOnly };
  }
  const res = flipSwitch(sw, decor.placed, switchBuiltIn(sw, decor.placed));
  // #1572: and its Bog pod's stock lanterns.
  if (res.ok && res.builtIn != null) setBogBuiltInLights(res.builtIn);
  if (!res.ok) {
    engine.toast?.(res.msg);
    engine.setData?.('homeLightLast', `switch:${id}:unwired`);
    return res;
  }
  engine.playSound?.('CLICK_SUCCESS', { volume: 0.45 });
  lightsChanged(engine, `switch:${id}:${res.on ? 'on' : 'off'}`);
  return res;
}

/** #1539: start (or, given the same switch, end) wiring a Light Switch in Decorate. */
function beginWiring(engine, id) {
  const sw = placedItem(decor, id);
  if (mode !== 'decorate' || !isLightSwitch(sw)) return false;
  if (wiring?.id === sw.id) return endWiring(engine);
  wiring = { id: sw.id };
  selected = { kind: 'furniture', id: sw.id };
  renderFurniture(engine);
  renderBar(engine);
  engine.setData?.('homeWiring', String(sw.id));
  return true;
}

function endWiring(engine) {
  if (!wiring) return false;
  wiring = null;
  engine.setData?.('homeWiring', '');
  if (scene) {
    renderFurniture(engine);
    if (mode) renderBar(engine);
  }
  return true;
}

/** #1539: a click while wiring: a lamp is wired or unwired; the switch itself, or the bare room, finishes. */
function wireClick(engine, item) {
  const sw = wiring ? placedItem(decor, wiring.id) : null;
  if (!sw || !item || item.id === sw.id) return endWiring(engine);
  const res = toggleWire(sw, item, decor.placed);
  if (!res.ok) {
    engine.toast?.(res.msg || LIGHT_SWITCH_TEXT.notALamp);
    engine.setData?.('homeWireLast', `refused:${res.reason}`);
    return res;
  }
  engine.playSound?.('CLICK_SUCCESS', { volume: 0.35 });
  engine.setData?.('homeWireLast', `${res.wired ? 'wired' : 'unwired'}:${item.id}:${res.count}`);
  renderFurniture(engine);
  renderBar(engine);
  engine.save?.();
  return res;
}

/** #1539: in Decorate, the wires from each Light Switch to its lamps (dotted; the one being wired or picked brighter). */
function drawSwitchWires(engine, layers) {
  if (mode !== 'decorate' || !engine.PIXI) return;
  const host = layers.front || layers.back;
  if (!host) return;
  const g = new engine.PIXI.Graphics();
  g.label = 'home-switch-wires';
  g.zIndex = 99998;
  const mid = (row) => {
    const b = furnitureBounds(row);
    return { x: b.x + b.w / 2, y: b.y + b.h / 2 };
  };
  let n = 0;
  for (const sw of decor.placed) {
    if (!isLightSwitch(sw)) continue;
    const lit = wiring?.id === sw.id || selected?.id === sw.id;
    const from = mid(sw);
    for (const lamp of wiredLights(sw, decor.placed)) {
      const to = mid(lamp);
      const len = Math.hypot(to.x - from.x, to.y - from.y);
      const steps = Math.max(1, Math.floor(len / 9));
      for (let i = 0; i < steps; i += 2) {
        const a = i / steps;
        const b = Math.min(1, (i + 1) / steps);
        g.moveTo(from.x + (to.x - from.x) * a, from.y + (to.y - from.y) * a).lineTo(from.x + (to.x - from.x) * b, from.y + (to.y - from.y) * b);
      }
      g.stroke({ width: lit ? 2.5 : 1.5, color: lit ? 0xffd76a : 0xfff3c4, alpha: lit ? 0.95 : 0.5 });
      g.circle(to.x, to.y, lit ? 4 : 3).fill({ color: lit ? 0xffd76a : 0xfff3c4, alpha: lit ? 0.95 : 0.5 });
      n++;
    }
  }
  engine.setData?.('homeSwitchWires', n);
  if (!n) {
    g.destroy();
    return;
  }
  host.addChild(g);
}

/** #1539: Decorate's buttons on a Light Switch: Wire lights (Done while wiring) and Flip. */
function switchButtons(engine, item) {
  if (!isLightSwitch(item)) return [];
  const on = wiring?.id === item.id;
  const n = wiredLights(item, decor.placed).length;
  const builtIn = switchBuiltIn(item, decor.placed);
  const works = switchWorks(item, decor.placed, builtIn);
  return [
    {
      label: on ? LIGHT_SWITCH_TEXT.done : LIGHT_SWITCH_TEXT.wire,
      title: LIGHT_SWITCH_TEXT.wireTip,
      pressed: on,
      attrs: { 'data-home-action': 'wire', 'data-home-wires': String(n) },
      onClick: () => (on ? endWiring(engine) : beginWiring(engine, item.id)),
    },
    {
      label: switchIsOn(item, decor.placed, builtIn) ? LIGHT_SWITCH_TEXT.turnOff : LIGHT_SWITCH_TEXT.turnOn,
      title: works ? LIGHT_SWITCH_TEXT.pressTip(works) : LIGHT_SWITCH_TEXT.unwired,
      disabled: !works,
      attrs: { 'data-home-action': 'switch-flip' },
      onClick: () => flipSwitchFor(engine, item.id),
    },
    {
      // I644: on a side wall it wears the slanted plate, whatever was picked.
      label: item.side ? LIGHT_SWITCH_TEXT.sidePlate : LIGHT_SWITCH_TEXT.plate(switchPlateOf(item).label),
      title: item.side ? LIGHT_SWITCH_TEXT.sideTip : LIGHT_SWITCH_TEXT.plateTip,
      disabled: Boolean(item.side),
      attrs: { 'data-home-action': 'plate', 'data-switch-plate': switchPlateOf(item).id },
      onClick: () => runFurnitureAction(engine, 'plate'),
    },
  ];
}

/** #1356 (I500): toggle a lamp on or off (Off -> Full, lit -> Off). Owner only. */
function toggleLightFor(engine, id) {
  const item = placedItem(decor, id);
  if (!item || !(ownLightOf(item) || hasUnderLight(item))) return { ok: false, reason: 'none' };
  if (!mayTendLightsHere(engine)) return { ok: false, reason: 'owner', msg: LIGHT_TEXT.ownerOnly };
  const changed = togglePieceLight(item);
  if (changed) engine.playSound?.('CLICK_SUCCESS', { volume: 0.4 });
  lightsChanged(engine, `toggle:${id}:${pieceLightLevel(item)}`);
  return { ok: true, level: pieceLightLevel(item), on: pieceLightLevel(item) > 0 };
}

/** #1448: placed home decor targets silenced by "Quiet finished decor" outside Decorate mode. */
const QUIET_DECOR_TARGETS = new Set(['home_seat', 'home_fireplace', 'home_lamp', 'snap_frame']);

function isQuietedDecorTarget(target) {
  if (!scene || scene.room !== 'interior' || mode || !decor?.quietDecor || !target) return false;
  return QUIET_DECOR_TARGETS.has(target.classId);
}

/** #1356 (I500): toggle "Quiet finished decor" on the current room/home and persist. */
function toggleQuietDecorFor(engine, on = null) {
  const res = setQuietDecor(decor, on);
  if (!res.ok) return res;
  if (res.quietDecor) {
    setHover(engine, null);
    // #1448: immediately drop any active cyan hover rim / reach glow and grab cursor.
    engine.setHoverTarget?.(null);
    const canvas = typeof document !== 'undefined' ? document.querySelector('#game-root canvas') : null;
    if (canvas?.style?.cursor === 'grab') canvas.style.cursor = '';
  }
  engine.refreshReachGlow?.();
  engine.playSound?.('UI_TOGGLE', { volume: 0.4 });
  engine.toast?.(res.quietDecor
    ? 'Quiet finished decor is on. Decorative pieces stay quiet outside Decorate mode.'
    : 'Quiet finished decor is off. All pieces highlight outside Decorate mode.', 2800);
  if (mode) renderBar(engine);
  publish(engine);
  engine.save?.();
  return res;
}

/** #1342 (I495): register or unregister the apartment wall switch target so it is completely gone when bareBulbHidden is true. */
function syncApartmentSwitchTarget(engine) {
  if (!scene || !inApartment() || inBogApartment()) return;
  const decor = apartmentDecor();
  const hidden = Boolean(decor?.bareBulbHidden);
  const existing = scene.aptSwitchTarget;
  if (hidden) {
    if (existing) {
      if (engine?.interactionTarget?.() === existing) engine.closeVerbMenu?.();
      engine?.unregister?.(existing);
      if (existing.sprite && !existing.sprite.destroyed) existing.sprite.destroy();
      scene.aptSwitchTarget = null;
    }
    return;
  }
  if (existing && existing.sprite && !existing.sprite.destroyed) {
    existing.sprite.visible = true;
    existing.sprite.eventMode = 'static';
    return;
  }
  const sw = apartmentSwitchSprite(engine);
  engine.entityLayer?.addChild(sw);
  const bulbOn = bulbLevel(decor?.bulb) > 0;
  scene.aptSwitchTarget = engine.register({
    classId: 'apartment_switch',
    featureId: HOMES_FEATURE_ID,
    label: APARTMENT_ROOM_TEXT.switchLabel,
    subtitle: bulbOn ? APARTMENT_ROOM_TEXT.switchOffTip : APARTMENT_ROOM_TEXT.switchOnTip,
    sprite: sw,
    state: { room: 'apartment' },
  });
}

/** #1342 (I495): pay 500 currants once for Conceal Bare Bulb (Electrical Work) in a standard apartment. */
function buyApartmentElectricalWorkFor(engine) {
  if (!inApartment() || inBogApartment()) {
    return { ok: false, reason: 'not_apartment', msg: 'Conceal Bare Bulb applies to standard apartments.' };
  }
  const d = apartmentDecor();
  const res = buyApartmentElectricalWork(d, engine?.pc);
  if (!res.ok) {
    if (res.msg) engine?.toast?.(res.msg, 2800);
    return res;
  }
  engine?.playSound?.('PURCHASE_ITEM', { volume: 0.55 });
  engine?.pushActivity?.(`You paid ${currantsText(res.cost)} for Electrical Work to remove the stock bulb, wire, and switch.`);
  engine?.toast?.('Stock bulb, wire, and switch removed. Restore anytime for free in Decorate.', 3200);
  engine?.updateHud?.();
  scene?.background?.redraw?.();
  syncApartmentSwitchTarget(engine);
  renderBar(engine);
  publish(engine);
  engine?.save?.();
  return res;
}

/** #1342 (I495): free show/hide toggle for the bare dangling bulb after electrical work is owned. */
function toggleApartmentBareBulbFor(engine, hidden = null) {
  if (!inApartment() || inBogApartment()) {
    return { ok: false, reason: 'not_apartment', msg: 'Conceal Bare Bulb applies to standard apartments.' };
  }
  const d = apartmentDecor();
  const res = toggleApartmentBareBulb(d, hidden);
  if (!res.ok) {
    if (res.msg) engine?.toast?.(res.msg, 2800);
    return res;
  }
  engine?.playSound?.('UI_TOGGLE', { volume: 0.45 });
  engine?.pushActivity?.(res.bareBulbHidden ? 'You removed your apartment stock bulb, wire, and switch.' : 'You restored your apartment stock bulb, wire, and switch.');
  scene?.background?.redraw?.();
  syncApartmentSwitchTarget(engine);
  renderBar(engine);
  publish(engine);
  engine?.save?.();
  return res;
}

/** Register or unregister the Bog Apartment pod lantern switch target when stock lights are hidden/shown. */
function syncBogSwitchTarget(engine) {
  if (!scene || !inBogApartment()) return;
  const d = apartmentDecor();
  // #1572: the stock switch goes only when every lantern of the layout shown is hidden.
  const hidden = bogAllLightsHidden(d, bogLayoutHere());
  const existing = scene.aptSwitchTarget;
  if (hidden) {
    if (existing) {
      if (engine?.interactionTarget?.() === existing) engine.closeVerbMenu?.();
      engine?.unregister?.(existing);
      if (existing.sprite && !existing.sprite.destroyed) existing.sprite.destroy();
      scene.aptSwitchTarget = null;
    }
    return;
  }
  if (existing && existing.sprite && !existing.sprite.destroyed) {
    existing.sprite.visible = true;
    existing.sprite.eventMode = 'static';
    return;
  }
  const bogStyle = scene?.bogStyle || activeBogStyleNow();
  const sw = bogApartmentSwitchSprite(engine, bogStyle, d?.bogFixtures);
  engine.entityLayer?.addChild(sw);
  const bulbOn = bulbLevel(d?.bulb) > 0;
  scene.aptSwitchTarget = engine.register({
    classId: 'apartment_switch',
    featureId: HOMES_FEATURE_ID,
    label: BOG_APARTMENT_TEXT.switchLabel,
    subtitle: bulbOn ? BOG_APARTMENT_TEXT.switchOffTip : BOG_APARTMENT_TEXT.switchOnTip,
    sprite: sw,
    state: { room: 'apartment', bogApartment: true, bogStyle },
  });
}

/** #1572: the Bog layout shown. */
function bogLayoutHere() {
  return scene?.bogStyle || activeBogStyleNow();
}

/** #1572 / #1715: does a stock lantern show in pod `podId` (the one it hangs in now)? */
function bogLightsShownIn(podId) {
  const layout = bogLayoutHere();
  const hidden = bogHiddenLightPods(aptDecor, layout);
  return bogLanternsIn(aptDecor, layout, podId).some((id) => !hidden.includes(id));
}

/** #1572: the pod you stand in when it has a stock lantern, else null. */
function bogLightPodHere(engine) {
  if (!inBogApartment()) return null;
  const p = engine?.player;
  if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.y)) return null;
  const layout = bogLayoutHere();
  const pod = bogNearestPod(layout, p.x - roomX0(), p.y - roomY0());
  return bogLanternsIn(aptDecor, layout, pod?.podId).length ? pod.podId : null;
}

/** #1572: Decorate's room-lights button follows you from pod to pod. */
let bogLightPodShown = null;
function syncBogLightPodBar(engine) {
  const here = mode && inBogApartment() ? bogLightPodHere(engine) : null;
  if (here === bogLightPodShown) return;
  bogLightPodShown = here;
  if (mode) renderBar(engine);
}

/**
 * #1572 (Austin 2026-12-19, Explainer dec-19-evening-check call 11 A): hide or show the stock lights of one
 * pod ("This room"; home-decor.js toggleBogPodLights). Free, as the all-at-once toggle.
 */
function toggleBogPodLightsFor(engine, podId = bogLightPodHere(engine), hidden = null) {
  if (!inBogApartment()) return { ok: false, reason: 'not_bog', msg: 'Stock fixture toggles apply to Bottletree apartments.' };
  // #1715: every lantern hanging in this pod now, wherever it started.
  const next = hidden == null ? bogLightsShownIn(podId) : Boolean(hidden);
  const lamps = bogLanternsIn(apartmentDecor(), bogLayoutHere(), podId);
  const done = (lamps.length ? lamps : [podId]).map((id) => toggleBogPodLights(apartmentDecor(), bogLayoutHere(), id, next));
  const res = done.find((row) => row.changed) || done[0];
  if (!res.ok) {
    if (res.msg) engine?.toast?.(res.msg, 2800);
    return res;
  }
  if (!res.changed) return res;
  engine?.playSound?.('UI_TOGGLE', { volume: 0.45 });
  engine?.pushActivity?.(res.hidden ? BOG_APARTMENT_TEXT.hidRoomLights : BOG_APARTMENT_TEXT.showedRoomLights);
  scene?.background?.redraw?.();
  syncBogSwitchTarget(engine);
  renderFurniture(engine);
  renderBar(engine);
  publish(engine);
  engine?.save?.();
  return res;
}

/**
 * #1572: a Bog apartment's stock lanterns as one more light of the room ({ on }), for "Turn all lights in this
 * room off/on" and Only this one; null when none shows. They share one switch (`bulb`), as the stock one works them.
 */
function bogBuiltInLights() {
  if (!inBogApartment()) return null;
  const d = apartmentDecor();
  if (!d || bogAllLightsHidden(d, bogLayoutHere())) return null;
  return { on: bulbLevel(d.bulb) > 0 };
}

/**
 * #1572 (Austin 2026-12-19, call 11 A): a placed Light Switch in your Bog apartment also works the stock
 * lanterns when its own pod has one shown. The lanterns are one circuit (`bulb`, as the stock switch works
 * them all), so it turns every shown lantern on or off. `rows` must be your apartment's (never a visit's).
 */
function switchBuiltIn(sw, rows) {
  if (!isLightSwitch(sw) || !aptDecor || rows !== aptDecor.placed) return null;
  const builtIn = bogBuiltInLights();
  if (!builtIn) return null;
  const layout = bogLayoutHere();
  const pod = bogNearestPod(layout, sw.x, sw.y)?.podId;
  return pod && bogLightsShownIn(pod) ? builtIn : null;
}

/** #1572: set the stock lanterns on or off (as their wall switch does). Returns 1 when they changed. */
function setBogBuiltInLights(on) {
  const now = bogBuiltInLights();
  if (!now || now.on === on) return 0;
  setBulb(on ? 1 : 0);
  return 1;
}

/** #1896: your apartment's own lights (the Tower's bulb, the Bog's lanterns) at `level`, 0 Off to 1 Full: kept, drawn, and the switch's tip as they are. */
function setBulb(level) {
  const d = apartmentDecor();
  d.bulb = bulbSetting(level);
  scene?.background?.syncBulb?.(d.bulb);
  const text = inBogApartment() ? BOG_APARTMENT_TEXT : APARTMENT_ROOM_TEXT;
  if (scene?.aptSwitchTarget) scene.aptSwitchTarget.subtitle = bulbLevel(d.bulb) > 0 ? text.switchOffTip : text.switchOnTip;
}

/** #1896: may this player set the lights of the apartment they stand in: their own, with any of them shown? */
function mayDimBuiltIn(engine) {
  if (!inApartment() || !mayTendLightsHere(engine)) return false;
  return inBogApartment() ? !bogAllLightsHidden(aptDecor, bogLayoutHere()) : aptDecor?.bareBulbHidden !== true;
}

/** #1896: the brightness of all the lights an apartment came with (0 Off to 1 Full). Owner only. */
function setBuiltInLightFor(engine, level) {
  if (!mayDimBuiltIn(engine)) return { ok: false, reason: 'owner', msg: LIGHT_TEXT.ownerOnly };
  setBulb(level);
  const now = bulbLevel(apartmentDecor().bulb);
  lightsChanged(engine, `builtin:${now}`);
  return { ok: true, level: now };
}

/** #1896: the wall switch's Brightness: a placed light's picker (Full, Bright, Soft, Low, Off), for all the built-in lights together. */
function openBuiltInLightPicker(engine, target) {
  if (typeof document === 'undefined') return false;
  if (!mayDimBuiltIn(engine)) {
    engine.toast?.(LIGHT_TEXT.ownerOnly);
    return false;
  }
  const f = canvasFrame(engine);
  const b = target?.sprite?.getBounds?.();
  if (!f || !b) return false;
  const at = (x, y) => ({ x: f.rect.left + x / f.k, y: f.rect.top + y / f.k });
  const a = at(b.x, b.y);
  const z = at(b.x + b.width, b.y + b.height);
  pieceMenuEcho = Date.now() + ECHO_MS;
  return homePieceMenu(engine).open({
    title: `${LIGHT_TEXT.pickerTitle}: ${target.label || APARTMENT_ROOM_TEXT.switchLabel}`,
    rows: lightStepRows(bulbLevel(apartmentDecor().bulb)),
    anchor: { left: a.x, top: a.y, right: z.x, bottom: z.y },
    owner: 'home-light:builtin',
    data: { homeLightPicker: 'builtin' },
    onPick: (rowId) => {
      const level = pickedLevel(rowId);
      if (level != null) setBuiltInLightFor(engine, level);
      return true;
    },
  });
}

/** Free hide/show toggle for Froughtful Villa Bog Apartment stock fixtures (BOG_STOCK_FIXTURES). */
function toggleBogStockFixtureFor(engine, kind, hidden = null) {
  if (!inBogApartment()) {
    return { ok: false, reason: 'not_bog', msg: 'Stock fixture toggles apply to Bottletree apartments.' };
  }
  const d = apartmentDecor();
  // I581: what stands on a wall shelf comes off first (toggleBogStockFixture asks it of the furniture).
  const holds = kind === 'shelves' && (hidden ?? d.bogHideShelves !== true) && builtInShelfHolds(engine);
  const res = holds ? { ok: false, reason: 'holding', msg: FIXTURE_TEXT.shelfHolds } : toggleBogStockFixture(d, kind, hidden);
  if (!res.ok) {
    engine?.playSound?.('CLICK_FAILURE', { volume: 0.4 });
    if (res.msg) engine?.toast?.(res.msg, 2800);
    return res;
  }
  engine?.playSound?.('UI_TOGGLE', { volume: 0.45 });
  const names = { rugs: 'stock rugs', lights: 'stock lights', logs: 'cellar logs', sign: 'Exit sign', shelves: 'wall shelves', charms: 'hanging charms' };
  const what = names[res.kind] || 'stock fixtures';
  engine?.pushActivity?.(res.hidden ? `You hid your Bottletree apartment ${what}.` : `You showed your Bottletree apartment ${what}.`);
  scene?.background?.redraw?.();
  if (res.kind === 'sign' && scene?.exitSign && !scene.exitSign.destroyed) scene.exitSign.visible = !res.hidden;
  if (res.kind === 'lights') {
    syncBogSwitchTarget(engine);
    renderFurniture(engine);
  }
  if (res.kind === 'shelves') {
    // The room is built again: nothing rests on a hidden shelf. A move from before can't go back onto one either.
    if (res.hidden) arrangeHistory.clear();
    if (selected?.kind === 'builtin') selected = null;
    const back = builtinsRows.find((r) => r.kind === 'shelves' && r.node === document.activeElement)?.node;
    return { ...res, drawn: builtinsChanged(engine).then(() => back?.focus({ preventScroll: true })) };
  }
  renderBar(engine);
  publish(engine);
  engine?.save?.();
  return res;
}

/** The room's switch: every light off, or every light that is off back on. Owner only. */
function setRoomLightsFor(engine, on) {
  if (!mayTendLightsHere(engine)) return { ok: false, reason: 'owner', msg: LIGHT_TEXT.ownerOnly };
  const n = setRoomLights(decor.placed, on) + setBogBuiltInLights(on);
  lightsChanged(engine, `room:${on ? 'on' : 'off'}:${n}`);
  return { ok: true, changed: n };
}

/**
 * #1173: light a Fireplace's fire (`on` true), put it out (false), or switch it (null). Owner only (Decorate,
 * or their own room); the room is drawn again and the house saved, as a light's switch is.
 */
function toggleFireFor(engine, id, on = null) {
  const item = placedItem(decor, id);
  if (!item || !isFireplace(item)) return { ok: false, reason: 'none' };
  if (!mayTendLightsHere(engine)) return { ok: false, reason: 'owner', msg: FIREPLACE_TEXT.ownerOnly };
  const next = on == null ? !fireplaceLit(item) : Boolean(on);
  const changed = setFireplaceLit(item, next);
  if (changed) {
    engine.playSound?.('CLICK_SUCCESS');
    engine.pushActivity?.(next ? FIREPLACE_TEXT.litLine : FIREPLACE_TEXT.outLine);
  }
  lightsChanged(engine, `fire:${id}:${next ? 'lit' : 'out'}`);
  return { ok: true, lit: next, changed };
}

/** A shelf's or a box's under-shelf light on or off (free). Owner only. */
function toggleUnderLightFor(engine, id, on = null) {
  const item = placedItem(decor, id);
  if (!item || !canUnderLight(item.classTsid)) return { ok: false, reason: 'none' };
  if (!mayTendLightsHere(engine)) return { ok: false, reason: 'owner', msg: LIGHT_TEXT.ownerOnly };
  const next = on == null ? !hasUnderLight(item) : Boolean(on);
  setUnderLight(item, next);
  lightsChanged(engine, `under:${id}:${next ? 'on' : 'off'}`);
  return { ok: true, on: next };
}

/** The world's right-click on a piece; true when it was this feature's. */
function loosePieceContext(engine, e) {
  if (!looseRoom(engine)) return false;
  const p = worldPoint(engine, e);
  const item = looseItemAt(engine, p);
  if (!item || engine.interactableAt?.(p.x, p.y)) return false;
  return openPieceMenu(engine, item, { x: e.clientX, y: e.clientY });
}

/** The world x span of the room on show (the house's frame, or a Tower floor). */
function roomSpan() {
  if (inBogApartment()) return { left: 0, right: BOG_APARTMENT.width };
  const room = scene?.background?.room;
  const x0 = roomX0();
  return { left: x0, right: x0 + (room?.width || interiorWidth(decor)) };
}

/** [ and ]: the placed piece (#1715: or built-in thing) left or right of the selected one (by x), with the camera on it. */
function selectAdjacent(engine, dir) {
  const builtins = builtinBoxes().map((b) => ({ id: b.key, builtin: true, x: b.x + b.w / 2 - roomX0(), z: -1 }));
  // #1777: what is set down in the room too (dropped items, Icons, Gnomes).
  const set = [
    ...roomStacks(engine).map((s) => ({ id: s.id, kind: 'stack', x: s.x - roomX0(), z: 0 })),
    ...placedThings(engine).map((t) => ({ id: thingKey(t), kind: 'thing', x: t.row.x - roomX0(), z: 0 })),
  ];
  const rows = [...decor.placed, ...builtins, ...set].sort((a, b) => a.x - b.x || a.z - b.z);
  const kindOf = (row) => row.kind || (row.builtin ? 'builtin' : 'furniture');
  if (!rows.length) return null;
  const at = selected ? rows.findIndex((row) => row.id === selected.id && kindOf(row) === selected.kind) : -1;
  let i;
  if (at < 0) {
    // From the middle of the view.
    const mid = (decorCamX ?? engine.player?.x ?? 0) - roomX0();
    i = dir > 0 ? rows.findIndex((row) => row.x >= mid) : rows.findLastIndex((row) => row.x <= mid);
    if (i < 0) i = dir > 0 ? 0 : rows.length - 1;
  } else i = (at + dir + rows.length) % rows.length;
  const item = rows[i];
  selected = { kind: kindOf(item), id: item.id };
  gripped = { ...selected };
  decorCamX = item.x + roomX0();
  decorPan = null;
  drawStackSelection(engine);
  renderFurniture(engine);
  renderBar(engine);
  publish(engine);
  return item;
}

// ---------------------------------------------------------------------------
// ARRANGE (ours, Austin 2026-12-12: the simplified Nudgery plan; js/home-arrange.js, js/nudgery.js).
// Free for everyone: undo and redo of the last 20 moves in Decorate and Cultivate (Ctrl+Z,
// Ctrl+Shift+Z, the bar's buttons) and the position readout on the selected piece. With Nudgery II:
// the grid (Shift+G), the guides (Alt places freely), arrow and nudge-pad nudging, and swapping two
// pieces by dropping one onto the other. Every result keeps to today's placement rules.
// ---------------------------------------------------------------------------

const arrangeHistory = createArrangeHistory();
let arrangePrefs = loadArrangePrefs(arrangeStorage());
/** Alt held: the grid and guides let go, and a drop never swaps. */
let freeHand = false;
/** What the carried piece lines up with now, and what a drop would swap with (drawn by drawArrangeLive). */
let arrangeLive = { lines: [], swapId: null, swapBox: null, cultLine: null };
let nudgeSaveTimer = 0;
let nudgeSceneTimer = 0;
let stackNudgeTimer = 0;
/** The readout node in the selected piece's actions (its words change in place as the piece moves). */
let readoutNode = null;
let arrangeLast = '';

function fineTouch(engine) {
  return hasFineTouch(engine?.learnedSkills);
}

/** The state an undo here works on: this room's furniture, or the yard being cultivated. */
function arrangeScope() {
  return mode === 'cultivate' ? activeCult() : decor;
}

/** A placed thing's fields an undo puts back (an Icon can be flipped, #1777). */
const THING_FIELDS = [...STACK_FIELDS, 'flip'];

/** What a move may change, now: the room's pieces, its own stacks and things on them; or the yard's cultivations. */
function captureArrange(engine, kind = mode === 'cultivate' ? 'cultivation' : 'furniture') {
  if (kind === 'cultivation') {
    const st = activeCult();
    return { scope: st, kind, parts: { cult: snapshotRows(st?.items, CULTIVATION_FIELDS) } };
  }
  const things = placedThings(engine).map((t) => ({ key: thingKey(t), x: t.row.x, y: t.row.y, ...(t.row.on != null ? { on: t.row.on } : {}), ...(t.row.flip === true ? { flip: true } : {}) }));
  return {
    scope: decor,
    kind,
    parts: {
      furniture: snapshotRows(decor?.placed, FURNITURE_FIELDS),
      stacks: snapshotRows(roomStackRows(engine), STACK_FIELDS),
      things: snapshotRows(things, THING_FIELDS, (t) => t.key),
      // #1715: the way out and the built-in things, whole.
      ...(inBogApartment() ? { builtins: { room: { set: JSON.stringify(decor?.bogFixtures || {}) } } } : {}),
    },
  };
}

/** Keep what changed since `start` as one move on the undo list (a run of nudges with `key` joins one). */
function commitArrange(engine, start, { key = null } = {}) {
  if (!start) return null;
  const now = captureArrange(engine, start.kind);
  if (now.scope !== start.scope) return null;
  const parts = {};
  for (const name of Object.keys(start.parts)) {
    const d = diffSnapshots(start.parts[name], now.parts[name]);
    if (d) parts[name] = d;
  }
  if (!Object.keys(parts).length) return null;
  // Another room's or yard's moves never undo here: a move in a new place starts a new list.
  if (arrangeHistory.size && !arrangeHistory.canUndo(start.scope) && !arrangeHistory.canRedo(start.scope)) arrangeHistory.clear();
  const entry = arrangeHistory.record({ scope: start.scope, kind: start.kind, key, parts });
  // The bar's Undo lights up (a nudge rebuilds nothing else).
  if (entry) renderBar(engine);
  return entry;
}

/** Put one side of a move back ('before' undoes, 'after' redoes); refused when it can no longer stand. */
function applyArrange(engine, entry, side) {
  if (entry.kind === 'cultivation') {
    const st = activeCult();
    const snap = entry.parts.cult?.[side] || {};
    const keep = snapshotRows(st.items, CULTIVATION_FIELDS);
    if (!applySnapshot(st.items, snap, CULTIVATION_FIELDS)) return { ok: false, reason: 'gone', msg: ARRANGE_TEXT.gone };
    for (const id of Object.keys(snap)) {
      const row = st.items.find((r) => String(r.id) === id);
      const fit = row ? placementCheck(st, row.protoClass, row.rx, row.id, { machines: yardMachinesFor(engine, st) }) : { ok: true };
      if (!fit.ok) {
        applySnapshot(st.items, keep, CULTIVATION_FIELDS);
        return { ok: false, reason: 'blocked', msg: ARRANGE_TEXT.blocked };
      }
    }
    engine.updateHud?.();
    engine.save();
    refreshAfterNudge(engine, 0);
    return { ok: true };
  }
  const snap = entry.parts.furniture?.[side] || {};
  const keep = snapshotRows(decor.placed, FURNITURE_FIELDS);
  const builtins = entry.parts.builtins?.[side]?.room;
  const fixturesWere = decor.bogFixtures;
  // Refused: the pieces and the built-in things as they were.
  const keepAll = () => {
    applySnapshot(decor.placed, keep, FURNITURE_FIELDS);
    if (!builtins) return;
    if (fixturesWere) decor.bogFixtures = fixturesWere;
    else delete decor.bogFixtures;
  };
  let shelves = [];
  if (builtins) {
    // #1715: the door goes back only where nothing stands now.
    const next = JSON.parse(builtins.set);
    const layout = bogLayoutHere();
    if (bogDoorBlocker(decor, layout, bogStyleSpec(layout, next).door)) return { ok: false, reason: 'blocked', msg: ARRANGE_TEXT.blocked };
    if (Object.keys(next).length) decor.bogFixtures = next;
    else delete decor.bogFixtures;
    // I601: what stands on a shelf now goes with it, put there since or not.
    shelves = carryBogShelves(decor, layout, fixturesWere, next);
  }
  const found = applySnapshot(decor.placed, snap, FURNITURE_FIELDS);
  if (Object.keys(snap).length && !found && !builtins) return { ok: false, reason: 'gone', msg: ARRANGE_TEXT.gone };
  // The room's rules still hold: inside its walls (an Un-expand since), on a piece that is still there.
  const bogOpt = inBogApartment()
    ? { bogStyle: scene?.bogStyle || activeBogStyleNow() }
    : (inApartment() ? { bogStyle: false } : null);
  for (const id of Object.keys(snap)) {
    const row = placedItem(decor, id);
    if (!row || isYardPiece(row)) continue;
    const s = snapPlacement(decor, row.classTsid, { x: row.x, y: row.y, ...(row.plat ? { plat: row.plat } : {}), ...(bogOpt || {}) }, row.id, row.upgradeId);
    if ((row.on != null && !placedItem(decor, row.on)) || (row.on == null && s && s.x !== row.x)) {
      keepAll();
      return { ok: false, reason: 'blocked', msg: ARRANGE_TEXT.blocked };
    }
  }
  // I450: a decoration put back on a table that has moved since stands on it where it is now.
  reseatRiders(decor);
  if (builtins && selected?.kind === 'builtin') selected = null;
  carryOnShelves(engine, shelves);
  if (applySnapshot(roomStackRows(engine), entry.parts.stacks?.[side] || {}, STACK_FIELDS)) engine.droppedItemsChanged?.();
  const things = entry.parts.things?.[side] || {};
  for (const t of Object.keys(things).length ? placedThings(engine) : []) {
    const v = things[thingKey(t)];
    if (!v) continue;
    t.row.x = v.x;
    t.row.y = v.y;
    if (v.on != null) t.row.on = v.on;
    else delete t.row.on;
    if (v.flip) t.row.flip = true;
    else delete t.row.flip;
    t.moved(engine);
  }
  if (builtins) builtinsChanged(engine);
  renderFurniture(engine);
  resnapMiniMap(engine, 'undo');
  engine.save();
  return { ok: true };
}

/** Undo (or with `redo`, redo) the last move here. */
function undoArrange(engine, redo = false) {
  if (!mode || !scene) return { ok: false, reason: 'mode' };
  if (placing || drag) cancelCarry(engine);
  const scope = arrangeScope();
  const entry = redo ? arrangeHistory.redo(scope) : arrangeHistory.undo(scope);
  if (!entry) {
    engine.playSound?.('CLICK_FAILURE', { volume: 0.4 });
    engine.toast?.(redo ? ARRANGE_TEXT.nothingToRedo : ARRANGE_TEXT.nothingToUndo, 1600);
    arrangeLast = `${redo ? 'redo' : 'undo'}:empty`;
    publish(engine);
    return { ok: false, reason: 'empty' };
  }
  const res = applyArrange(engine, entry, redo ? 'after' : 'before');
  if (!res.ok) {
    if (res.reason === 'blocked') arrangeHistory.putBack(entry, redo ? 'redo' : 'undo');
    else arrangeHistory.discard(entry);
    engine.playSound?.('CLICK_FAILURE', { volume: 0.4 });
    engine.toast?.(res.msg, 2400);
  } else engine.playSound?.('UI_TOGGLE', { volume: 0.4 });
  arrangeLast = `${redo ? 'redo' : 'undo'}:${res.ok ? 'ok' : res.reason}`;
  renderBar(engine);
  publish(engine);
  return res;
}

function setArrangePrefs(engine, next) {
  arrangePrefs = saveArrangePrefs(arrangeStorage(), next);
  drawArrangeGridNow(engine);
  if (placing) updateGhost(engine);
  renderBar(engine);
  publish(engine);
}

/** Shift+G and the grid button: the grid on or off (Nudgery II); without it, says what teaches it. */
function toggleArrangeGrid(engine) {
  if (!fineTouch(engine)) {
    engine.playSound?.('CLICK_FAILURE', { volume: 0.4 });
    engine.toast?.(FINE_TOUCH_TEACHES, 2600);
    return false;
  }
  engine.playSound?.('UI_TOGGLE', { volume: 0.4 });
  setArrangePrefs(engine, toggleGrid(arrangePrefs));
  return true;
}

/** The faint grid over the room or along the yard, while a mode is on with the grid on (Nudgery II). */
function drawArrangeGridNow(engine) {
  if (!scene) return;
  const step = mode && fineTouch(engine) ? gridStep(arrangePrefs) : 0;
  const layer = engine?.entityLayer;
  if (!step || !layer || !engine.PIXI) {
    scene.arrangeGrid = drawArrangeGrid(engine?.PIXI, null, scene.arrangeGrid);
    return;
  }
  if (mode === 'decorate' && scene.room === 'interior' && decor) {
    const bogStyle = inBogApartment() ? (scene?.bogStyle || activeBogStyleNow()) : (inApartment() ? false : null);
    const room = placementRoom(decor, bogStyle);
    const x0 = roomX0();
    const y0 = bogStyle ? roomY0() : 0;
    if (bogStyle) {
      const pods = bogAllPodBounds(bogStyle, decor.bogFixtures);
      const regions = pods.map((pod) => {
        const pxs = [];
        for (let x = pod.left; x <= pod.right; x += step) pxs.push(x + x0);
        const pys = [];
        const wallBase = pod.floorY - INTERIOR.wallMarginBottom;
        for (let y = wallBase; y >= pod.ceilingY; y -= step) pys.push(y + y0);
        return {
          podId: pod.podId,
          xs: pxs,
          ys: pys,
          top: pod.ceilingY + y0,
          bottom: pod.floorY + y0,
          left: pod.left + x0,
          right: pod.right + x0,
        };
      });
      scene.arrangeGrid = drawArrangeGrid(engine.PIXI, layer, scene.arrangeGrid, { regions });
    } else {
      const xs = [];
      for (let x = room.start; x <= room.end; x += step) xs.push(x + x0);
      const ys = [];
      for (let y = WALL_BASE_Y_ARRANGE; y >= INTERIOR.wallTop; y -= step) ys.push(y);
      scene.arrangeGrid = drawArrangeGrid(engine.PIXI, layer, scene.arrangeGrid, { xs, ys, top: INTERIOR.ceilingY, bottom: INTERIOR.floorFront, left: room.start + x0, right: room.end + x0 });
    }
    return;
  }
  if (mode === 'cultivate') {
    const st = activeCult();
    const layout = homeStreetLayout(st);
    const xs = [];
    for (let rx = Math.ceil(layout.minRx / step) * step; rx <= layout.maxRx; rx += step) xs.push(layout.houseX + rx);
    const ground = yardGroundY(st);
    scene.arrangeGrid = drawArrangeGrid(engine.PIXI, layer, scene.arrangeGrid, { xs, top: ground - 70, bottom: ground + 10, z: 11 });
    return;
  }
  scene.arrangeGrid = drawArrangeGrid(engine.PIXI, null, scene.arrangeGrid);
}
const WALL_BASE_Y_ARRANGE = INTERIOR.floorY - INTERIOR.wallMarginBottom;

function drawArrangeLive(engine) {
  if (!scene) return;
  const swapRow = arrangeLive.swapId != null && mode === 'decorate' ? placedItem(decor, arrangeLive.swapId) : null;
  const sb = swapRow ? furnitureBounds(swapRow) : arrangeLive.swapBox;
  const lines = [...arrangeLive.lines];
  if (arrangeLive.cultLine) {
    const st = activeCult();
    const g = yardGroundY(st);
    lines.push({ axis: 'x', at: arrangeLive.cultLine.at + homeStreetLayout(st).houseX, from: g - 110, to: g + 10, kind: arrangeLive.cultLine.kind });
  }
  scene.arrangeGuides = drawArrangeGuides(engine.PIXI, engine.entityLayer, scene.arrangeGuides, {
    lines,
    x0: arrangeLive.cultLine ? 0 : roomX0(),
    y0: arrangeLive.cultLine ? 0 : roomY0(),
    swapBox: sb ? { x: sb.x + (swapRow ? roomX0() : 0), y: sb.y + (swapRow ? roomY0() : 0), w: sb.w, h: sb.h } : null,
  });
  engine.setData('homeGuide', [...arrangeLive.lines.map((l) => `${l.axis}:${l.kind}:${Math.round(l.at)}`), ...(arrangeLive.cultLine ? [`rx:${arrangeLive.cultLine.kind}:${arrangeLive.cultLine.at}`] : [])].join(','));
  engine.setData('homeSwapTarget', arrangeLive.swapId ?? '');
}

function clearArrangeLive(engine) {
  arrangeLive = { lines: [], swapId: null, swapBox: null, cultLine: null };
  if (scene) drawArrangeLive(engine);
}

/** The pointer in room px (what a drop is let go over), or null when it is not over the room. */
function pointerRoom() {
  return pointer.inside && carryBy === 'pointer' ? toRoom(pointer) : null;
}

/**
 * Where a carried piece goes with the grid and guides (Nudgery II, not with Alt), and the piece a drop
 * would swap with. `spot`: the room point the drag asks for (its foot). Returns { spot, lines, swap }.
 */
function arrangeFurnitureSpot(engine, spot) {
  const out = { spot, lines: [], swap: null };
  if (!placing || placing.kind !== 'furniture' || !spot || !decor || freeHand || !fineTouch(engine) || placing.classTsid === DOOR_CLASS) return out;
  const moved = placing.moveId ? placedItem(decor, placing.moveId) : null;
  if (moved) {
    const p = pointerRoom();
    const boxes = renderOrder(decor).reverse().filter((row) => row.id !== moved.id && !isYardPiece(row)).map((row) => ({ row, box: pieceBox(row) }));
    let target = p ? swapTargetAt(moved, p, boxes) : null;
    // I450: a small plant let go over a table stands on it, and before it stands on the floor; it swaps only with another on the same top. And
    // nothing but another small decoration swaps with one that stands on a piece.
    const small = smallDecoBase(moved.classTsid, moved.upgradeId);
    const top = target && small ? snapPlacement(decor, moved.classTsid, spot, moved.id, moved.upgradeId || '') : null;
    if ((top?.on != null && target.on !== top.on) || (top?.builtInShelf && !target.builtInShelf)) target = null;
    if (small && target?.on == null && holdsSmallDeco(target)) target = null;
    if (target?.on != null && !small && smallDecoBase(target.classTsid, target.upgradeId)) target = null;
    if (target && !furnitureSwapRefusal(moved, target, { doorClass: DOOR_CLASS })) {
      out.swap = target;
      return out;
    }
  }
  const step = gridStep(arrangePrefs);
  let s = step ? gridFurnitureSpot(decor, placing.classTsid, spot, step) : spot;
  if (arrangePrefs.guides) {
    const snapped = snapPlacement(decor, placing.classTsid, spot, placing.moveId || null, placing.upgradeId || '');
    if (snapped && !snapped.yard) {
      const row = { ...snapped, classTsid: placing.classTsid, upgradeId: placing.upgradeId || '' };
      const others = decor.placed.filter((r) => r.id !== placing.moveId && !isYardPiece(r) && r.slot === snapped.slot).map((r) => pieceBox(r));
      const yFree = snapped.slot === 'wall';
      const g = alignGuide(pieceBox(row), others, { yFree });
      if (g.lines.some((l) => l.axis === 'x')) s = { ...s, x: snapped.x + g.dx, ...(snapped.plat ? { plat: snapped.plat } : {}) };
      if (g.lines.some((l) => l.axis === 'y')) s = { ...s, y: snapped.y + g.dy };
      // A line shows only where the piece truly lines up once the room's own rules set it down (they may
      // move it on, off another piece or the wall's end).
      const landed = g.lines.length ? snapPlacement(decor, placing.classTsid, s, placing.moveId || null, placing.upgradeId || '') : null;
      out.lines = landed && !landed.yard ? alignGuide(pieceBox({ ...landed, classTsid: placing.classTsid, upgradeId: placing.upgradeId || '' }), others, { yFree, snap: 0.5 }).lines : [];
    }
  }
  out.spot = s;
  return out;
}

/**
 * A carried cultivation's rx with the grid and guides (Nudgery II, not with Alt), and the cultivation a
 * drop would swap with (a nudged one let go over another; #1359: on apartment balconies, 2-slot swapping
 * is free for everyone while still skipping grid/guides). Returns { rx, line, swap }.
 */
function arrangeCultivationRx(engine, st, rx) {
  const out = { rx, line: null, swap: null };
  if (!placing || placing.kind !== 'cultivation') return out;
  if (isBalcony(st)) {
    if (placing.moveId) {
      const other = cultivationUnder(st, rx, placing.moveId);
      if (other) out.swap = other;
    }
    return out;
  }
  if (freeHand || !fineTouch(engine)) return out;
  if (placing.moveId) {
    const other = cultivationUnder(st, rx, placing.moveId);
    if (other) {
      out.swap = other;
      return out;
    }
  }
  const step = gridStep(arrangePrefs);
  if (step) out.rx = snapToGrid(rx, step, 0);
  if (arrangePrefs.guides) {
    const others = st.items.filter((r) => r.id !== placing.moveId).map((r) => ({ rx: r.rx, half: footprint(r.protoClass) }));
    const g = cultivationGuide(rx, footprint(placing.protoClass), others);
    if (g.line) {
      out.rx = g.rx;
      out.line = g.line;
    }
  }
  return out;
}

/** Whether a swap of the carried cultivation with `other` would stand (tried and put back). */
function cultivationSwapFits(engine, st, other) {
  const me = st.items.find((r) => r.id === placing?.moveId);
  if (!me || !other) return { ok: false };
  const was = [me.rx, other.rx];
  const res = swapCultivations(st, me.id, other.id, engine.learnedSkills, { machines: yardMachinesFor(engine, st) });
  me.rx = was[0];
  other.rx = was[1];
  return res;
}

/** What rests on a moved piece goes with it: its stacks, and an Icon or a Garden Gnome on it (as placeAtPointer). */
function carryRiders(engine, id, dx, dy) {
  if (!dx && !dy) return;
  let carried = 0;
  for (const row of roomStackRows(engine)) {
    if (row.on !== id) continue;
    row.x += dx;
    row.y += dy;
    carried += 1;
  }
  if (carried) engine.droppedItemsChanged?.();
  for (const t of dx ? placedThings(engine) : []) {
    if (t.row.on !== id) continue;
    t.row.x += dx;
    t.moved(engine);
  }
}

/** Swap the carried piece with `target` (a drop onto it): both keep to the room's rules. */
function swapCarriedFurniture(engine, target) {
  const id = placing.moveId;
  const res = swapFurniture(decor, id, target.id, { doorClass: DOOR_CLASS });
  if (res.ok) {
    for (const m of res.moves) carryRiders(engine, m.id, m.dx, m.dy);
    const a = placedItem(decor, id);
    engine.pushActivity(ARRANGE_TEXT.swapped(pieceLabel(a, furnitureDef(a.classTsid).label), pieceLabel(target, furnitureDef(target.classTsid).label)));
  }
  return res;
}

/** Save soon after a run of nudges (a held key or pad), not on every pixel. */
function saveAfterNudge(engine) {
  clearTimeout(nudgeSaveTimer);
  nudgeSaveTimer = setTimeout(() => {
    nudgeSaveTimer = 0;
    engine.save();
  }, 350);
}

/** A cultivation nudged redraws the yard (refreshHomeScene) once the nudges stop. */
function refreshAfterNudge(engine, wait = 160) {
  clearTimeout(nudgeSceneTimer);
  const keep = selected;
  nudgeSceneTimer = setTimeout(() => {
    nudgeSceneTimer = 0;
    engine.refreshHomeScene?.();
    if (keep && mode === 'cultivate' && activeCult().items.some((r) => r.id === keep.id)) {
      selected = keep;
      drawCultivationMarkers(engine);
      renderBar(engine);
    }
  }, wait);
}

/**
 * Nudge the selected piece (Nudgery II): `dir` [dx, dy], `fast` a grid step (10 px with no grid).
 * A nudge the room's rules refuse moves nothing and says why where they have words. Returns the result.
 */
/**
 * QA (homeArrange 'swap'): what letting piece `a` go over piece `b` does in this mode ('furniture' or
 * 'cultivation'), the same rules, the same undo entry and the same save, without the pointer.
 */
function swapForQa(engine, kind, a, b) {
  if (kind === 'cultivation' && mode === 'cultivate') {
    const st = activeCult();
    const start = captureArrange(engine, 'cultivation');
    const res = swapCultivations(st, a, b, engine.learnedSkills, { machines: yardMachinesFor(engine, st) });
    arrangeLast = `swap:${res.ok ? 'ok' : res.reason || 'no'}`;
    if (res.ok) {
      commitArrange(engine, start);
      engine.save();
      refreshAfterNudge(engine);
    } else if (res.msg) engine.toast?.(res.msg, 2000);
    publish(engine);
    return res;
  }
  if (kind === 'furniture' && mode === 'decorate' && fineTouch(engine)) {
    const start = captureArrange(engine, 'furniture');
    const res = swapFurniture(decor, a, b, { doorClass: DOOR_CLASS });
    arrangeLast = `swap:${res.ok ? 'ok' : res.reason || 'no'}`;
    if (res.ok) {
      for (const m of res.moves) carryRiders(engine, m.id, m.dx, m.dy);
      commitArrange(engine, start);
      renderFurniture(engine);
      engine.save();
    } else if (res.msg) engine.toast?.(res.msg, 2000);
    publish(engine);
    return res;
  }
  return { ok: false, reason: 'mode' };
}

function nudgeSelected(engine, dir, fast = false) {
  if (selected?.kind === 'builtin') return nudgeBuiltin(engine, dir, fast);
  if (!fineTouch(engine)) {
    engine.toast?.(FINE_TOUCH_TEACHES, 2600);
    return { ok: false, reason: 'skill' };
  }
  const dist = nudgeDistance(fast, arrangePrefs);
  let res = { ok: false, reason: 'none' };
  const group = pickedNow();
  if (mode === 'decorate' && selected?.kind === 'thing') {
    // #1538: a thing (or the picked things) nudges along the line it stands on.
    res = nudgeThings(engine, dir, dist);
  } else if (mode === 'decorate' && selected?.kind === 'stack') {
    res = nudgeStack(engine, dir, dist);
  } else if (group.length) {
    // Nudgery III: the picked pieces nudge together (up and down only when all hang on the wall).
    const start = captureArrange(engine, 'furniture');
    res = moveGroup(decor, group, dir[0] * dist, dir[1] * dist, { doorClass: DOOR_CLASS });
    if (res.ok && !res.moves.length) res = { ok: false, reason: 'edge' };
    if (res.ok) {
      for (const m of res.moves) carryRiders(engine, m.id, m.dx, m.dy);
      commitArrange(engine, start, { key: `nudge:g:${group.join('.')}` });
      renderFurniture(engine);
      saveAfterNudge(engine);
    }
  } else if (mode === 'decorate' && selected?.kind === 'furniture') {
    const row = placedItem(decor, selected.id);
    if (!row || row.classTsid === DOOR_CLASS) res = { ok: false, reason: 'door' };
    else {
      const start = captureArrange(engine, 'furniture');
      const bogOpt = inBogApartment()
    ? { bogStyle: scene?.bogStyle || activeBogStyleNow() }
    : (inApartment() ? { bogStyle: false } : null);
      // I644: at the corner a Light Switch goes round it, onto the side wall or back.
      const round = dir[1] ? null : switchRoundCorner(decor, row, Math.sign(dir[0]));
      const was = { x: row.x, y: row.y };
      res = round == null ? nudgeFurniture(decor, row.id, dir, dist, bogOpt) : moveFurniture(decor, row.id, { x: round, y: row.y });
      if (round != null) res = { ...res, dx: row.x - was.x, dy: row.y - was.y };
      if (res.ok) {
        carryRiders(engine, row.id, res.dx, res.dy);
        commitArrange(engine, start, { key: `nudge:f:${row.id}` });
        renderFurniture(engine);
        saveAfterNudge(engine);
      }
    }
  } else if (mode === 'cultivate' && selected?.kind === 'cultivation' && !dir[1]) {
    const st = activeCult();
    const item = st.items.find((r) => r.id === selected.id);
    if (item) {
      const start = captureArrange(engine, 'cultivation');
      const was = item.rx;
      res = nudgeCultivation(st, item.id, item.rx + dir[0] * dist, engine.learnedSkills, { machines: yardMachinesFor(engine, st) });
      if (res.ok && item.rx === was) res = { ok: false, reason: 'edge' };
      if (res.ok) {
        commitArrange(engine, start, { key: `nudge:c:${item.id}` });
        engine.save();
        refreshAfterNudge(engine);
      }
    }
  }
  if (!res.ok) {
    engine.playSound?.('CLICK_FAILURE', { volume: 0.3 });
    if (res.msg) engine.toast?.(res.msg, 2000);
  }
  arrangeLast = `nudge:${res.ok ? 'ok' : res.reason || 'no'}`;
  syncReadout();
  syncFloating(engine);
  publish(engine);
  return res;
}

// ---------------------------------------------------------------------------
// STEWARD (ours, Austin 2026-12-12: the simplified Nudgery plan; js/home-steward.js, js/nudgery.js).
// With Nudgery III in Decorate: Shift-click pieces, or drag a box on empty floor, to pick several;
// drag one of them (or nudge) to move them together; Line up and Space evenly in their actions; Tilt
// left and right on a small decoration. Every move keeps to today's placement rules, is one undo
// entry and saves as any move does.
// ---------------------------------------------------------------------------

/** The picked pieces (room ids, the first picked first), and the room they were picked in. */
let picked = [];
let pickedScope = null;
/** A box being dragged on the floor ({ from, to } in room px), or a group being moved. */
let pickBox = null;
let groupDrag = null;
let stewardLast = '';
/** #1538: the picked things (Icons, Garden Gnomes: thingKey), the first picked first, and a group of them being dragged. */
let pickedThings = [];
let thingGroupDrag = null;

function steward(engine) {
  return hasSteward(engine?.learnedSkills);
}

/** The picked group as it stands now: two or more pieces still here, with the selected one among them; else []. */
function pickedNow() {
  if (mode !== 'decorate' || selected?.kind !== 'furniture' || pickedScope !== decor || !decor) return [];
  const ids = picked.filter((id) => pickable(placedItem(decor, id), { doorClass: DOOR_CLASS }));
  return ids.length >= 2 && ids.includes(selected.id) ? ids : [];
}

function setPicked(engine, ids, focus = null) {
  picked = [...new Set(ids)];
  pickedScope = decor;
  const at = focus != null && picked.includes(focus) ? focus : picked[picked.length - 1];
  selected = at != null ? { kind: 'furniture', id: at } : null;
  stewardLast = `picked:${picked.length}`;
  drawStackSelection(engine);
  renderFurniture(engine);
  renderBar(engine);
  syncFloating(engine, true);
  publish(engine);
}

function clearPicked() {
  picked = [];
  pickedThings = [];
  pickedScope = null;
}

// --- #1538 (ours, report #1538): the things set down in your room (an Icon, a Garden Gnome) arrange as
// pieces do. With Nudgery II a selected thing nudges left and right (it stands on what is under it) and
// snaps to the grid and guides as it is dragged; with Nudgery III, Shift-click or a box picks several,
// and they move, space out and line up together. js/home-things-arrange.js holds the rules.

/** A placed thing as the arranging rules take it (world px). */
function thingSpec(t) {
  const b = t.box();
  return { key: thingKey(t), x: Number(t.row.x), y: Number(t.row.y), on: t.row.on ?? null, w: Number(b?.w) || 0 };
}

/** Set each moved thing where the rules put it; `engine` null only redraws it (a drag in progress, a nudge run saved later). */
function applyThingMoves(engine, moves, eng = engine) {
  for (const m of moves || []) {
    const t = findThing(engine, m.key);
    if (!t) continue;
    t.row.x = m.x;
    t.row.y = m.y;
    if (m.on != null) t.row.on = m.on;
    else delete t.row.on;
    t.moved(eng);
  }
}

/** The picked things as they stand now: two or more still here, with the selected one among them; else []. */
function pickedThingsNow(engine) {
  if (mode !== 'decorate' || selected?.kind !== 'thing' || pickedScope !== decor || !decor) return [];
  const keys = pickedThings.filter((k) => findThing(engine, k));
  return keys.length >= 2 && keys.includes(selected.id) ? keys : [];
}

function setPickedThings(engine, keys, focus = null) {
  picked = [];
  pickedThings = [...new Set(keys)];
  pickedScope = decor;
  const at = focus != null && pickedThings.includes(focus) ? focus : pickedThings[pickedThings.length - 1];
  selected = at != null ? { kind: 'thing', id: at } : null;
  stewardLast = `picked:${pickedThings.length}`;
  drawStackSelection(engine);
  renderFurniture(engine);
  renderBar(engine);
  syncFloating(engine, true);
  publish(engine);
}

/** Shift-click on a thing: it joins the picked things, or leaves them (Nudgery III). */
function toggleThingPicked(engine, key) {
  const now = pickedThingsNow(engine);
  const base = now.length ? now : selected?.kind === 'thing' && findThing(engine, selected.id) ? [selected.id] : [];
  const next = togglePick(base, key);
  setPickedThings(engine, next, next.includes(key) ? key : null);
}

/** The things to move for a nudge or the arranging buttons: the picked ones, else the selected one. */
function thingsToArrange(engine) {
  const group = pickedThingsNow(engine);
  const keys = group.length ? group : mode === 'decorate' && selected?.kind === 'thing' ? [selected.id] : [];
  return keys.map((k) => findThing(engine, k)).filter(Boolean);
}

/** Nudge the selected thing (or the picked things) along: one undo entry per run, saved when it stops. */
function nudgeThings(engine, dir, dist) {
  const list = thingsToArrange(engine);
  if (!list.length) return { ok: false, reason: 'none' };
  if (dir[1]) return { ok: false, reason: 'axis', msg: THINGS_TEXT.axis };
  const start = captureArrange(engine, 'furniture');
  const res = fitThingsDelta(list.map(thingSpec), dir[0] * dist, (x, y) => restSpotAt(x, y));
  if (!res.ok || !res.moves.length) return res.ok ? { ok: false, reason: 'edge', msg: THINGS_TEXT.edge } : res;
  applyThingMoves(engine, res.moves, null);
  commitArrange(engine, start, { key: `nudge:t:${list.map(thingKey).join('.')}` });
  drawStackSelection(engine);
  saveAfterNudge(engine);
  return res;
}

/**
 * #1777: a dropped item of your own nudges along what it stands on, as an Icon does. One on the floor
 * everyone may take from is the server's (R50): it moves by a drag only.
 */
function nudgeStack(engine, dir, dist) {
  const row = stackRow(engine, selected.id);
  if (!row) return { ok: false, reason: 'gone' };
  if (row.shared) return { ok: false, reason: 'shared', msg: THINGS_TEXT.shared };
  if (dir[1]) return { ok: false, reason: 'axis', msg: THINGS_TEXT.axis };
  const live = roomStackRows(engine).find((r) => r.id === row.id);
  if (!live) return { ok: false, reason: 'gone' };
  const x0 = roomX0();
  const y0 = roomY0();
  const span = roomSpan();
  const rest = live.float === true
    ? (x) => ({ x: Math.max(span.left, Math.min(span.right, x)), y: live.y, on: live.on ?? null })
    : (x, y) => {
      const t = stackSpotAt({ x: x - x0, y: y - y0 }, { classTsid: live.classTsid, band: cleanStackBand(live.band) });
      return t ? { x: t.x + x0, y: t.y, on: t.on ?? null } : null;
    };
  const start = captureArrange(engine, 'furniture');
  const res = fitThingsDelta([{ key: live.id, x: live.x, y: live.y, on: live.on ?? null, w: 0 }], dir[0] * dist, rest);
  if (!res.ok || !res.moves.length) return res.ok ? { ok: false, reason: 'edge', msg: THINGS_TEXT.edge } : res;
  live.x = res.moves[0].x;
  const spr = stackSprite(engine, live.id);
  if (spr) spr.x = live.x;
  commitArrange(engine, start, { key: `nudge:s:${live.id}` });
  drawStackSelection(engine);
  // Saved, and drawn where it now belongs, once the nudges stop.
  clearTimeout(stackNudgeTimer);
  stackNudgeTimer = setTimeout(() => {
    stackNudgeTimer = 0;
    engine.droppedItemsChanged?.();
  }, 350);
  return res;
}

/** The selected Icon turned the other way (#1777): one undo entry, saved. */
function flipThing(engine) {
  const t = selected?.kind === 'thing' ? findThing(engine, selected.id) : null;
  if (!t?.canFlip) return { ok: false, reason: 'none' };
  const start = captureArrange(engine, 'furniture');
  if (t.row.flip === true) delete t.row.flip;
  else t.row.flip = true;
  t.moved(engine);
  commitArrange(engine, start);
  engine.playSound?.('ITEM_DROP', { volume: 0.35 });
  syncFloating(engine, true);
  publish(engine);
  return { ok: true, flip: t.row.flip === true };
}

/** Line up or Space evenly on the picked things: one undo entry, saved. */
function arrangeThings(engine, how) {
  const keys = pickedThingsNow(engine);
  if (!steward(engine) || keys.length < 2) return { ok: false, reason: 'none' };
  const specs = keys.map((k) => thingSpec(findThing(engine, k)));
  const restAt = (x, y) => restSpotAt(x, y);
  const start = captureArrange(engine, 'furniture');
  const res = how === 'line' ? lineUpThings(specs, keys[0], restAt) : spaceThingsEvenly(specs, restAt);
  if (res.ok) {
    applyThingMoves(engine, res.moves);
    commitArrange(engine, start);
  }
  return res;
}

/**
 * Where a dragged thing goes with the grid and guides (Nudgery II, not with Alt): `p` the room point
 * it is let go over. Its centre takes the grid's nearest line and the guides of the room's other
 * things and pieces (left, centre, right). Returns { p, lines } (room px).
 */
function arrangeThingPoint(engine, t, p) {
  const out = { p, lines: [] };
  if (!t || !p || mode !== 'decorate' || freeHand || !fineTouch(engine) || !decor) return out;
  const step = gridStep(arrangePrefs);
  let x = step ? snapToGrid(p.x, step, placementRoom(decor).start) : p.x;
  if (arrangePrefs.guides) {
    const b = t.box();
    const x0 = roomX0();
    const y0 = roomY0();
    const boxAt = (spot) => (spot ? thingGuideBox({ x: spot.x + x0 - b.w / 2, y: spot.y - b.h, w: b.w, h: b.h }, x0, y0) : null);
    const others = [
      ...placedThings(engine).filter((o) => thingKey(o) !== thingKey(t)).map((o) => thingGuideBox(o.box(), x0, y0)),
      ...(decor.placed || []).filter((r) => !isYardPiece(r)).map((r) => pieceBox(r)),
    ];
    const first = boxAt(stackSpotAt({ x, y: p.y }));
    const g = first ? alignGuide(first, others) : null;
    if (g?.lines.length) x += g.dx;
    const landed = g?.lines.length ? boxAt(stackSpotAt({ x, y: p.y })) : null;
    out.lines = landed ? alignGuide(landed, others, { snap: 0.5 }).lines : [];
  }
  out.p = { x, y: p.y };
  return out;
}

/** The picked things follow a drag (world px from where it began), each resting where it is let go. */
function moveThingGroupDrag(engine, to) {
  const g = thingGroupDrag;
  if (!g) return;
  applyThingMoves(engine, g.base, null);
  let dx = to.x - g.from.x;
  let dy = to.y - g.from.y;
  const step = fineTouch(engine) && !freeHand ? gridStep(arrangePrefs) : 0;
  if (step) dx = Math.round(dx / step) * step;
  const res = dropThingsBy(g.base, dx, dy, (x, y) => restSpotAt(x, y));
  if (res.ok) applyThingMoves(engine, res.moves, null);
  g.moves = res.ok ? res.moves : [];
  drawStackSelection(engine);
}

/** The picked things let go: one undo entry, saved (or, cancelled, back where they were). */
function endThingGroupDrag(engine, cancelled = false) {
  const g = thingGroupDrag;
  thingGroupDrag = null;
  if (!g) return;
  const moved = g.moves.some((m) => { const b = g.base.find((x) => x.key === m.key); return b && (b.x !== m.x || b.y !== m.y || (b.on ?? null) !== (m.on ?? null)); });
  if (cancelled || !moved) {
    applyThingMoves(engine, g.base, null);
    stewardLast = 'group:none';
  } else {
    applyThingMoves(engine, g.moves);
    commitArrange(engine, g.start);
    stewardLast = `group:things:${g.moves.length}`;
  }
  drawStackSelection(engine);
  renderBar(engine);
  syncFloating(engine, true);
  publish(engine);
}

/** A selected thing's floating actions: its name, Pick up, and (Nudgery II, on touch) the nudge pad. */
function thingPop(engine) {
  if (selected?.kind !== 'thing' || placing) return null;
  const t = findThing(engine, selected.id);
  if (!t) return null;
  const group = pickedThingsNow(engine);
  if (group.length) return thingGroupPop(engine, group);
  const actions = t.pickUp ? [{ label: 'Pick up', attrs: { 'data-home-thing': 'pickup' }, onClick: () => { selected = null; t.pickUp(engine); drawStackSelection(engine); syncFloating(engine, true); publish(engine); } }] : [];
  const flip = t.row.flip === true;
  if (t.canFlip) actions.unshift({ label: 'Flip', pressed: flip, title: 'Turn it the other way', attrs: { 'data-home-thing': 'flip' }, onClick: () => flipThing(engine) });
  const sub = [fineTouch(engine) ? '' : FINE_TOUCH_TEACHES, behindHint()].filter(Boolean).join(' ');
  return { key: `t:${selected.id}:${flip ? 1 : 0}:${sub ? 1 : 0}`, title: t.label, sub, actions, extra: arrangePopParts(engine, { vertical: false }) };
}

/** The picked things' floating actions: Line up and Space evenly (and the nudge pad on touch). */
function thingGroupPop(engine, keys) {
  const actions = [
    { label: STEWARD_TOOLS_TEXT.lineUp, title: STEWARD_TOOLS_TEXT.lineUpTip, attrs: { 'data-home-steward': 'line' }, onClick: () => arrangeGroup(engine, 'line') },
    { label: STEWARD_TOOLS_TEXT.spaceEvenly, title: keys.length < 3 ? STEWARD_TOOLS_TEXT.fewToSpace : STEWARD_TOOLS_TEXT.spaceTip, disabled: keys.length < 3, attrs: { 'data-home-steward': 'space' }, onClick: () => arrangeGroup(engine, 'space') },
  ];
  const extra = [];
  if (typeof document !== 'undefined' && isTouchUi(document)) {
    extra.push(nudgePad(document, {
      vertical: false,
      labels: { pad: ARRANGE_TEXT.nudgePad, left: ARRANGE_TEXT.nudgeLeft, right: ARRANGE_TEXT.nudgeRight, up: ARRANGE_TEXT.nudgeUp, down: ARRANGE_TEXT.nudgeDown },
      onNudge: (dir, fast) => nudgeSelected(engine, dir, fast).ok,
    }));
  }
  return { key: `tg:${keys.join('.')}`, title: STEWARD_TOOLS_TEXT.picked(keys.length), sub: '', actions, extra };
}

/** Shift-click: a piece joins the picked group, or leaves it (Nudgery III). */
function togglePicked(engine, item) {
  const now = pickedNow();
  const base = now.length ? now : selected?.kind === 'furniture' && placedItem(decor, selected.id) ? [selected.id] : [];
  const next = togglePick(base.filter((id) => pickable(placedItem(decor, id), { doorClass: DOOR_CLASS })), item.id);
  setPicked(engine, next, next.includes(item.id) ? item.id : null);
}

/** The box on the floor (room px), drawn in the room as it is dragged. */
function drawPickBox(engine) {
  if (scene?.pickBoxView && !scene.pickBoxView.destroyed) scene.pickBoxView.destroy();
  if (scene) scene.pickBoxView = null;
  if (!pickBox || !scene?.furnitureLayer) return;
  const { PIXI } = engine;
  const g = new PIXI.Graphics();
  const l = Math.min(pickBox.from.x, pickBox.to.x);
  const t = Math.min(pickBox.from.y, pickBox.to.y);
  const w = Math.abs(pickBox.to.x - pickBox.from.x);
  const h = Math.abs(pickBox.to.y - pickBox.from.y);
  g.rect(l, t, w, h).fill({ color: 0xffd76a, alpha: 0.1 });
  g.rect(l, t, w, h).stroke({ width: 1.5, color: 0xffd76a, alpha: 0.9 });
  g.zIndex = 10000;
  (scene.furnitureFrontLayer || scene.furnitureLayer).addChild(g);
  scene.pickBoxView = g;
}

/** A box let go: what it touches is picked (one piece: just selected). */
function endPickBox(engine) {
  const box = pickBox;
  pickBox = null;
  drawPickBox(engine);
  if (!box) return;
  // #1538: a box round two or more things (Icons, Gnomes) picks those, in front of the pieces behind them.
  const x0 = roomX0();
  const y0 = roomY0();
  const keys = thingsInBox(placedThings(engine).map((t) => ({ key: thingKey(t), box: t.box() })), { x: box.from.x + x0, y: box.from.y + y0 }, { x: box.to.x + x0, y: box.to.y + y0 });
  if (keys.length >= 2) {
    const order = placedThings(engine).map((t) => ({ key: thingKey(t), x: t.row.x })).filter((t) => keys.includes(t.key)).sort((a, b) => a.x - b.x).map((t) => t.key);
    setPickedThings(engine, order, order[0]);
    return;
  }
  const ids = boxSelect(decor, box.from, box.to, { doorClass: DOOR_CLASS });
  if (ids.length >= 2) setPicked(engine, ids, ids[0]);
  else {
    clearPicked();
    selected = ids.length ? { kind: 'furniture', id: ids[0] } : null;
    stewardLast = `picked:${ids.length}`;
    renderFurniture(engine);
    renderBar(engine);
    syncFloating(engine, true);
    publish(engine);
  }
}

/** A drag of a picked piece: the whole group follows by the pointer's way (room px), stopping at a wall. */
function moveGroupDrag(engine, to) {
  const g = groupDrag;
  if (!g) return;
  applySnapshot(decor.placed, g.base, FURNITURE_FIELDS);
  let dx = to.x - g.from.x;
  let dy = g.upDown ? to.y - g.from.y : 0;
  const step = fineTouch(engine) && !freeHand ? gridStep(arrangePrefs) : 0;
  if (step) {
    dx = Math.round(dx / step) * step;
    dy = Math.round(dy / step) * step;
  }
  const res = fitGroupDelta(decor, g.ids, dx, dy, { doorClass: DOOR_CLASS });
  g.dx = res.ok ? res.dx : 0;
  g.dy = res.ok ? res.dy : 0;
  renderFurniture(engine);
}

/** The group let go: what rests on each piece follows, one undo entry, saved. */
function endGroupDrag(engine, cancelled = false) {
  const g = groupDrag;
  groupDrag = null;
  if (!g) return;
  if (cancelled || (!g.dx && !g.dy)) {
    applySnapshot(decor.placed, g.base, FURNITURE_FIELDS);
    stewardLast = 'group:none';
  } else {
    for (const row of groupLeaders(decor, g.ids, { doorClass: DOOR_CLASS })) {
      const was = g.base[row.id];
      if (was) carryRiders(engine, row.id, row.x - was.x, row.y - was.y);
    }
    commitArrange(engine, g.start);
    engine.save();
    resnapMiniMap(engine, 'group');
    stewardLast = `group:${g.dx},${g.dy}`;
  }
  renderFurniture(engine);
  renderBar(engine);
  syncFloating(engine, true);
  publish(engine);
}

/** The picked pieces' arranging tools by name (js/home-steward.js). */
function arrangePieces(group, how) {
  const opts = { doorClass: DOOR_CLASS };
  if (how === 'line') return lineUp(decor, group, group[0], opts);
  if (how === 'line-column') return lineUpColumn(decor, group, group[0], opts);
  if (how === 'space-column') return spaceColumn(decor, group, opts);
  return spaceEvenly(decor, group, opts);
}

/** Line up or Space evenly on the picked group, along or (wall pieces) up and down: one undo entry, saved. */
function arrangeGroup(engine, how) {
  const group = pickedNow();
  const things = pickedThingsNow(engine).length > 0;
  if (!steward(engine) || (group.length < 2 && !things)) return { ok: false, reason: 'none' };
  const start = things ? null : captureArrange(engine, 'furniture');
  const res = things ? arrangeThings(engine, how) : arrangePieces(group, how);
  if (res.ok && things) {
    drawStackSelection(engine);
    engine.playSound?.('UI_TOGGLE', { volume: 0.4 });
    engine.toast?.(how.startsWith('line') ? STEWARD_TOOLS_TEXT.lined : STEWARD_TOOLS_TEXT.spaced, 1600);
  } else if (res.ok) {
    for (const m of res.moves) carryRiders(engine, m.id, m.dx, m.dy);
    commitArrange(engine, start);
    engine.save();
    engine.playSound?.('UI_TOGGLE', { volume: 0.4 });
    engine.toast?.(how.startsWith('line') ? STEWARD_TOOLS_TEXT.lined : STEWARD_TOOLS_TEXT.spaced, 1600);
  } else {
    engine.playSound?.('CLICK_FAILURE', { volume: 0.4 });
    if (res.msg) engine.toast?.(res.msg, 2200);
  }
  stewardLast = `${how}:${res.ok ? 'ok' : res.reason}`;
  renderFurniture(engine);
  syncFloating(engine, true);
  publish(engine);
  return res;
}

/** Tilt the selected decoration a step (dir -1 or 1; 0 straightens): one undo entry, saved. */
function tiltSelected(engine, dir) {
  if (!steward(engine)) {
    engine.toast?.(STEWARD_TEACHES, 2600);
    return { ok: false, reason: 'skill' };
  }
  if (mode !== 'decorate' || selected?.kind !== 'furniture') return { ok: false, reason: 'none' };
  const start = captureArrange(engine, 'furniture');
  const res = tiltFurniture(decor, selected.id, dir, { doorClass: DOOR_CLASS });
  if (res.ok) {
    commitArrange(engine, start, { key: `tilt:${selected.id}` });
    saveAfterNudge(engine);
  } else {
    engine.playSound?.('CLICK_FAILURE', { volume: 0.3 });
    if (res.msg) engine.toast?.(res.msg, 1800);
  }
  stewardLast = `tilt:${res.ok ? res.tilt : res.reason}`;
  renderFurniture(engine);
  syncFloating(engine, true);
  publish(engine);
  return res;
}

/** The picked group's floating actions: Line up and Space evenly (and the nudge pad on touch). */
function groupPop(engine, group) {
  const T = STEWARD_TOOLS_TEXT;
  const few = group.length < 3;
  // #1765: pieces hung on the wall line up and space both ways; the rest only along.
  const both = groupMovesUpDown(decor, group, { doorClass: DOOR_CLASS });
  const button = (how, label, title, disabled = false) => ({ label, title, ...(disabled ? { disabled } : {}), attrs: { 'data-home-steward': how }, onClick: () => arrangeGroup(engine, how) });
  const actions = both ? [
    button('line', T.lineRow, T.lineRowTip),
    button('line-column', T.lineColumn, T.lineColumnTip),
    button('space', T.spaceRow, few ? T.fewToSpace : T.spaceTip, few),
    button('space-column', T.spaceColumn, few ? T.fewToSpace : T.spaceColumnTip, few),
  ] : [
    button('line', T.lineUp, T.lineUpTip),
    button('space', T.spaceEvenly, few ? T.fewToSpace : T.spaceTip, few),
  ];
  const extra = [];
  if (isTouchUi(document)) {
    extra.push(nudgePad(document, {
      vertical: groupMovesUpDown(decor, group, { doorClass: DOOR_CLASS }),
      labels: { pad: ARRANGE_TEXT.nudgePad, left: ARRANGE_TEXT.nudgeLeft, right: ARRANGE_TEXT.nudgeRight, up: ARRANGE_TEXT.nudgeUp, down: ARRANGE_TEXT.nudgeDown },
      onNudge: (dir, fast) => nudgeSelected(engine, dir, fast).ok,
    }));
  }
  return { key: `g:${group.join('.')}`, title: STEWARD_TOOLS_TEXT.picked(group.length), sub: '', actions, extra };
}

/** Tilt left, Tilt right (and Straighten once tilted) for a small decoration, with Nudgery III. */
function tiltButtons(engine, item) {
  if (!steward(engine) || !canTilt(item, { doorClass: DOOR_CLASS })) return [];
  const t = Number(item.tilt) || 0;
  return [
    { label: STEWARD_TOOLS_TEXT.tiltLeft, title: STEWARD_TOOLS_TEXT.tiltTip, disabled: t <= -TILT_MAX, attrs: { 'data-home-action': 'tilt-left' }, onClick: () => tiltSelected(engine, -1) },
    { label: STEWARD_TOOLS_TEXT.tiltRight, title: STEWARD_TOOLS_TEXT.tiltTip, disabled: t >= TILT_MAX, attrs: { 'data-home-action': 'tilt-right' }, onClick: () => tiltSelected(engine, 1) },
    ...(t ? [{ label: STEWARD_TOOLS_TEXT.straighten, attrs: { 'data-home-action': 'tilt-straight' }, onClick: () => tiltSelected(engine, 0) }] : []),
  ];
}

/** Whether the room's saved layouts are open (their actions float under the Layouts button). */
let layoutsOpen = false;

/** The Layouts button: open or close the room's saved layouts (Nudgery III; greyed without it). */
function toggleLayouts(engine) {
  if (!steward(engine)) {
    engine.playSound?.('CLICK_FAILURE', { volume: 0.4 });
    engine.toast?.(STEWARD_TEACHES, 2600);
    return false;
  }
  if (mode !== 'decorate' || !decor) return false;
  layoutsOpen = !layoutsOpen;
  if (layoutsOpen) {
    builtinsOpen = false;
    if (placing || drag) cancelCarry(engine);
    clearPicked();
    selected = null;
    drawStackSelection(engine);
    renderFurniture(engine);
  }
  engine.playSound?.('UI_TOGGLE', { volume: 0.4 });
  renderBar(engine);
  syncFloating(engine, true);
  publish(engine);
  return layoutsOpen;
}

/** Keep the room as it stands in slot `i`, or arrange it as slot `i` keeps it (one undo entry, saved). */
function runLayout(engine, how, i) {
  if (!steward(engine) || mode !== 'decorate' || !decor) return { ok: false, reason: 'mode' };
  let res;
  if (how === 'save') {
    res = saveLayout(decor, i, '', { doorClass: DOOR_CLASS });
    if (res.ok) {
      engine.save();
      engine.toast?.(STEWARD_TOOLS_TEXT.layoutSaved(res.name), 1800);
    }
  } else {
    const start = captureArrange(engine, 'furniture');
    res = useLayout(decor, i, { doorClass: DOOR_CLASS });
    if (res.ok) {
      for (const m of res.moved) carryRiders(engine, m.id, m.dx, m.dy);
      commitArrange(engine, start);
      engine.save();
      resnapMiniMap(engine, 'layout');
      engine.toast?.(res.missed ? STEWARD_TOOLS_TEXT.layoutPart(res.name, res.missed) : STEWARD_TOOLS_TEXT.layoutUsed(res.name), 2400);
    } else if (res.msg) engine.toast?.(res.msg, 2200);
  }
  engine.playSound?.(res.ok ? 'UI_TOGGLE' : 'CLICK_FAILURE', { volume: 0.4 });
  stewardLast = `layout:${how}:${i}:${res.ok ? (res.missed ?? 'ok') : res.reason}`;
  renderFurniture(engine);
  renderBar(engine);
  syncFloating(engine, true);
  publish(engine);
  return res;
}

/** The layouts' floating actions: for each of the three, Use it (when kept) and Save here. */
function layoutsPop(engine) {
  const list = normalizeLayouts(decor?.layouts);
  const actions = [];
  for (let i = 0; i < LAYOUT_SLOTS; i++) {
    const slot = list[i];
    const name = slot?.name || `Layout ${i + 1}`;
    actions.push({ label: `${STEWARD_TOOLS_TEXT.layoutUse} ${name}`, disabled: !slot, title: slot ? STEWARD_TOOLS_TEXT.layoutUsed(name) : STEWARD_TOOLS_TEXT.layoutEmpty, attrs: { 'data-home-layout': `use:${i}` }, onClick: () => runLayout(engine, 'use', i) });
    actions.push({ label: `${STEWARD_TOOLS_TEXT.layoutSave}: ${name}`, title: `Keep the room as it is now as ${name}`, attrs: { 'data-home-layout': `save:${i}` }, onClick: () => runLayout(engine, 'save', i) });
  }
  actions.push({ label: 'Close', attrs: { 'data-home-layout': 'close' }, onClick: () => toggleLayouts(engine) });
  return { key: `layouts:${list.map((x) => x?.name || '').join('|')}`, title: STEWARD_TOOLS_TEXT.layouts, sub: STEWARD_TOOLS_TEXT.layoutsTip, actions, extra: [] };
}

// --- I581 (ours: Glitch's apartments had no Decorate): one list of what a Bog apartment came with, each shown or
// hidden by its own switch. It stands under its button, as the layouts' actions do.
let builtinsOpen = false;
/** The list's rows as drawn: { kind, node }. They are kept while the list is open, so the keyboard stays on a switch. */
let builtinsRows = [];

function toggleBuiltinsList(engine, keys = false) {
  if (mode !== 'decorate' || !inBogApartment()) return false;
  builtinsOpen = !builtinsOpen;
  if (builtinsOpen) {
    layoutsOpen = false;
    if (placing || drag) cancelCarry(engine);
    clearPicked();
    selected = null;
    drawStackSelection(engine);
    renderFurniture(engine);
  }
  engine.playSound?.('UI_TOGGLE', { volume: 0.4 });
  renderBar(engine);
  publish(engine);
  // By the keyboard: on to the first switch, and back to the button when it closes.
  if (keys) (builtinsOpen ? builtinsRows[0]?.node : builtinsButton())?.focus({ preventScroll: true });
  return builtinsOpen;
}

/** The list's rows now: [{ kind, shown }] ("Lights in this room" only in a pod with a lantern, the Exit sign only with a ladder out). */
function builtinsListed(engine) {
  const spec = bogStyleSpec(bogLayoutHere(), decor?.bogFixtures);
  const room = bogLightPodHere(engine);
  return [
    { kind: 'lights', shown: !bogAllLightsHidden(decor, bogLayoutHere()) },
    ...(room ? [{ kind: 'roomLights', shown: bogLightsShownIn(room), pod: room }] : []),
    { kind: 'rugs', shown: decor?.bogHideRugs !== true },
    { kind: 'shelves', shown: decor?.bogHideShelves !== true },
    { kind: 'charms', shown: decor?.bogHideCharms !== true },
    { kind: 'logs', shown: decor?.bogHideLogs !== true },
    ...(spec.door?.ceilingExit ? [{ kind: 'sign', shown: decor?.bogHideSign !== true }] : []),
  ];
}

function builtinsPop(engine) {
  const rows = builtinsListed(engine);
  const key = `builtins:${rows.map((r) => r.kind).join()}`;
  if (builtinsRows.key !== key && typeof document !== 'undefined') {
    builtinsRows = rows.map(({ kind }) => {
      const node = document.createElement('button');
      node.type = 'button';
      node.className = 'hb-builtin';
      node.setAttribute('role', 'switch');
      node.dataset.bogFixture = kind === 'roomLights' ? 'room-lights' : kind;
      node.title = FIXTURE_TEXT.showTips[kind];
      const name = document.createElement('span');
      name.textContent = FIXTURE_TEXT.shows[kind];
      const track = document.createElement('span');
      track.className = 'hb-switch';
      track.setAttribute('aria-hidden', 'true');
      node.append(name, track);
      node.addEventListener('click', () => {
        const now = builtinsListed(engine).find((r) => r.kind === kind);
        if (!now) return;
        if (kind === 'roomLights') toggleBogPodLightsFor(engine, now.pod, now.shown);
        else toggleBogStockFixtureFor(engine, kind, now.shown);
      });
      return { kind, node };
    });
    builtinsRows.key = key;
  }
  for (const { kind, node } of builtinsRows) {
    const now = rows.find((r) => r.kind === kind);
    node.setAttribute('aria-checked', String(now?.shown === true));
    if (now?.pod) node.dataset.bogPod = now.pod;
  }
  return { key, title: FIXTURE_TEXT.list, sub: FIXTURE_TEXT.listSub, actions: [], extra: builtinsRows.map((r) => r.node) };
}

/** I581: whether anything is set down on a built-in wall shelf: your furniture, a stack, or a thing like an Icon. */
function builtInShelfHolds(engine) {
  if ((decor?.placed || []).some((row) => row.builtInShelf === true)) return true;
  const shelves = bogBuiltInShelves(bogLayoutHere(), decor?.bogFixtures);
  const x0 = roomX0();
  const y0 = roomY0();
  const on = (row) => row.on == null && shelves.some((s) => Math.abs(Number(row.y) - y0 - s.top) <= 2 && Number(row.x) - x0 >= s.left - 2 && Number(row.x) - x0 <= s.right + 2);
  return roomStackRows(engine).some(on) || placedThings(engine).some((t) => on(t.row));
}

/** The list's button that shows: the banner's, or its twin in the tray's footer (a small Classic window). */
const builtinsButton = () => (typeof document === 'undefined' ? null : [...document.querySelectorAll('[data-bog-list]')].find((n) => n.getClientRects().length) || null);

/** The list goes by its button, at the banner's right end, where notices do not cover it. */
function builtinsAnchor() {
  const b = builtinsButton();
  const r = b?.getBoundingClientRect();
  if (!r) return null;
  const end = b.closest('.hb-banner')?.getBoundingClientRect().right;
  return { x: end ? end - (ui?.builder?.pop?.offsetWidth || 0) / 2 : r.left + r.width / 2, y: r.top, bottom: r.bottom };
}

/** Under the Layouts button on the bar, or (I581) the Built-in things one. */
function layoutsAnchor() {
  if (builtinsOpen) return builtinsAnchor();
  const b = typeof document !== 'undefined' ? document.querySelector('[data-home-arrange="layouts"]') : null;
  const r = b?.getBoundingClientRect?.();
  return r ? { x: r.left + r.width / 2, y: r.top, bottom: r.bottom } : null;
}

/** QA: a placed piece's middle in page px (a real click's target), or null. */
function piecePage(engine, row) {
  if (mode !== 'decorate' || !row) return null;
  const b = furnitureBounds(row);
  const at = clientPoint(engine, b.x + b.w / 2 + roomX0(), b.y + b.h / 2);
  return at ? { x: Math.round(at.x), y: Math.round(at.y) } : null;
}

/** QA: the picked group, its last action, and the selected piece's tilt. */
function publishSteward(engine) {
  const group = pickedNow();
  const things = pickedThingsNow(engine);
  engine.setData('homeStewardPicked', (things.length ? things : group).join(','));
  engine.setData('homeStewardLast', stewardLast);
  const row = mode === 'decorate' && selected?.kind === 'furniture' ? placedItem(decor, selected.id) : null;
  engine.setData('homeTilt', row ? String(Number(row.tilt) || 0) : '');
  engine.setData('homeLayouts', mode === 'decorate' && decor ? normalizeLayouts(decor.layouts).map((x) => (x ? x.name : '')).join('|') : '');
}

/** The keys: Ctrl+Z, Ctrl+Shift+Z (or Ctrl+Y), Shift+G, and the arrows on a selected piece (Nudgery II). */
function arrangeKey(engine, e) {
  const k = String(e.key || '');
  const stop = () => {
    e.preventDefault();
    e.stopImmediatePropagation();
    return true;
  };
  if ((e.ctrlKey || e.metaKey) && !e.altKey && (k === 'z' || k === 'Z' || k === 'y' || k === 'Y')) {
    stop();
    undoArrange(engine, k === 'y' || k === 'Y' || e.shiftKey);
    return true;
  }
  if (e.ctrlKey || e.metaKey || e.altKey) return false;
  if (e.shiftKey && (k === 'G' || k === 'g')) {
    stop();
    toggleArrangeGrid(engine);
    return true;
  }
  const arrow = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[k];
  // #1715: a built-in thing's arrows need no Nudgery (they are how it moves without a drag).
  const builtin = mode === 'decorate' && selected?.kind === 'builtin';
  if (!arrow || placing || stamping || !(fineTouch(engine) || builtin)) return false;
  if (e.target?.closest?.('[role="tab"], .count-pop, .hb-tray')) return false;
  const on = (mode === 'decorate' && ['furniture', 'thing', 'stack'].includes(selected?.kind)) || (mode === 'cultivate' && selected?.kind === 'cultivation');
  if (!on && !builtin) return false;
  stop();
  // Nudgery III: with several pieces picked, Shift is still the fast nudge (a Shift-click picks).
  nudgeSelected(engine, arrow, e.shiftKey);
  return true;
}

/** The bar's buttons: Undo and Redo for everyone; the grid, its size and the guides with Nudgery II (greyed without). */
function arrangeBannerActions(engine) {
  const scope = arrangeScope();
  const skill = fineTouch(engine);
  const canUndo = arrangeHistory.canUndo(scope);
  const canRedo = arrangeHistory.canRedo(scope);
  const gridOn = skill && arrangePrefs.grid !== 'off';
  return [
    { label: ARRANGE_TEXT.undo, icon: '↶', className: 'hb-arrange', disabled: !canUndo, title: canUndo ? ARRANGE_TEXT.undoTip : ARRANGE_TEXT.nothingToUndo, attrs: { 'data-home-arrange': 'undo', 'aria-keyshortcuts': 'Control+Z' }, onClick: () => undoArrange(engine) },
    { label: ARRANGE_TEXT.redo, icon: '↷', className: 'hb-arrange', disabled: !canRedo, title: canRedo ? ARRANGE_TEXT.redoTip : ARRANGE_TEXT.nothingToRedo, attrs: { 'data-home-arrange': 'redo', 'aria-keyshortcuts': 'Control+Shift+Z' }, onClick: () => undoArrange(engine, true) },
    { label: ARRANGE_TEXT.grid, icon: '▦', className: 'hb-arrange', pressed: gridOn, disabled: !skill, title: skill ? ARRANGE_TEXT.gridTip : FINE_TOUCH_TEACHES, attrs: { 'data-home-arrange': 'grid', 'aria-keyshortcuts': 'Shift+G' }, onClick: () => toggleArrangeGrid(engine) },
    ...(gridOn ? [{ label: GRID_LABELS[arrangePrefs.grid], className: 'hb-arrange hb-arrange-size', title: `${ARRANGE_TEXT.gridSize}: ${GRID_LABELS[arrangePrefs.grid]} (${gridStep(arrangePrefs)} px). Click for the next size.`, attrs: { 'data-home-arrange': 'grid-size' }, onClick: () => setArrangePrefs(engine, nextGridSize(arrangePrefs)) }] : []),
    { label: ARRANGE_TEXT.guides, icon: '⫼', className: 'hb-arrange', pressed: skill && arrangePrefs.guides, disabled: !skill, title: skill ? ARRANGE_TEXT.guidesTip : FINE_TOUCH_TEACHES, attrs: { 'data-home-arrange': 'guides' }, onClick: () => setArrangePrefs(engine, { ...arrangePrefs, guides: !arrangePrefs.guides }) },
    // Nudgery III: the room's saved layouts (Decorate only; greyed without it, once Nudgery II's tools are yours).
    ...(mode === 'decorate' && skill ? [{ label: STEWARD_TOOLS_TEXT.layouts, icon: '▤', className: 'hb-arrange', pressed: layoutsOpen, disabled: !steward(engine), title: steward(engine) ? STEWARD_TOOLS_TEXT.layoutsTip : STEWARD_TEACHES, attrs: { 'data-home-arrange': 'layouts' }, onClick: () => toggleLayouts(engine) }] : []),
  ];
}

/** Without Nudgery II, the line under the banner that says what teaches the greyed tools. */
function arrangeNote(engine) {
  return fineTouch(engine) ? '' : FINE_TOUCH_TEACHES;
}

/** The readout's words for the selected piece now. */
function readoutText() {
  if (mode === 'decorate' && selected?.kind === 'furniture') {
    const row = placedItem(decor, selected.id);
    if (!row) return '';
    const host = row.on != null ? placedItem(decor, row.on) : null;
    const bogOpt = inBogApartment()
    ? { bogStyle: scene?.bogStyle || activeBogStyleNow() }
    : (inApartment() ? { bogStyle: false } : null);
    return furnitureReadout(decor, row, host, host ? pieceLabel(host, furnitureDef(host.classTsid).label) : '', bogOpt)?.text || '';
  }
  if (mode === 'cultivate' && selected?.kind === 'cultivation') {
    const st = activeCult();
    const row = st.items.find((r) => r.id === selected.id);
    return row ? cultivationReadout(row, homeStreetLayout(st).minRx)?.text || '' : '';
  }
  return '';
}

function syncReadout() {
  const text = readoutText();
  // The pop keeps its nodes while its key stands, so the readout shown may be an earlier build's.
  const shown = typeof document !== 'undefined' && document.querySelectorAll ? [...document.querySelectorAll('[data-home-readout]')] : [];
  for (const node of new Set([readoutNode, ...shown])) if (node?.isConnected && node.textContent !== text) node.textContent = text;
}

/** The selected piece's readout and (Nudgery II, on touch) its nudge pad, for its floating actions. */
function arrangePopParts(engine, { vertical = true } = {}) {
  if (typeof document === 'undefined') return [];
  readoutNode = el('p', { class: 'hb-readout', 'data-home-readout': '1', 'aria-live': 'polite', text: readoutText() });
  const parts = [readoutNode];
  if (fineTouch(engine) && isTouchUi(document)) {
    parts.push(nudgePad(document, {
      vertical,
      labels: { pad: ARRANGE_TEXT.nudgePad, left: ARRANGE_TEXT.nudgeLeft, right: ARRANGE_TEXT.nudgeRight, up: ARRANGE_TEXT.nudgeUp, down: ARRANGE_TEXT.nudgeDown },
      onNudge: (dir, fast) => nudgeSelected(engine, dir, fast).ok,
    }));
  }
  return parts;
}

/** QA: the undo list, the grid and guides, the last undo, nudge or swap. */
function publishArrange(engine) {
  const scope = arrangeScope();
  engine.setData('homeArrange', `${arrangeHistory.canUndo(scope) ? arrangeHistory.size : 0},${arrangeHistory.canRedo(scope) ? arrangeHistory.redoSize : 0},${arrangePrefs.grid},${arrangePrefs.guides ? 1 : 0},${fineTouch(engine) ? 1 : 0}`);
  engine.setData('homeArrangeLast', arrangeLast);
  engine.setData('homeReadout', readoutText());
  publishSteward(engine);
}

/** Arrows while carrying with the keys: move the ghost (Shift: further), the camera keeps it in view. */
function moveKeyCarry(engine, [dx, dy], fast) {
  if (!keyCarry) return;
  const step = fast ? 60 : 15;
  keyCarry = { x: keyCarry.x + dx * step, y: keyCarry.y + dy * step };
  const span = panSpan();
  const maxY = inTreehouse() ? Math.max(INTERIOR.floorY, treehouseYard().floorY) : INTERIOR.floorY;
  keyCarry.x = Math.max(span.left, Math.min(span.right, keyCarry.x));
  keyCarry.y = Math.max(INTERIOR.ceilingTop, Math.min(maxY, keyCarry.y));
  const w = engine.camera?.w || 960;
  const cx = decorCamX ?? engine.player?.x ?? 0;
  if (keyCarry.x < cx - w / 2 + 140) decorCamX = keyCarry.x + w / 2 - 140;
  else if (keyCarry.x > cx + w / 2 - 140) decorCamX = keyCarry.x - w / 2 + 140;
  updateGhost(engine);
  syncFloating(engine);
}

// --- the hover glow (HandOfDecorator updateHighlightedLISView: glow on the piece under the cursor)

function setHover(engine, id) {
  if (id === hoverId) return;
  hoverId = id;
  drawHover(engine);
  engine.setData('homeHover', hoverId ?? '');
}

let glowFilter = null;
function drawHover(engine) {
  if (scene?.hoverGlow && !scene.hoverGlow.destroyed) scene.hoverGlow.destroy({ children: true });
  if (scene) scene.hoverGlow = null;
  const view = hoverId != null && !placing && !stamping && !(selected?.kind === 'furniture' && selected.id === hoverId)
    ? scene?.furnitureViews?.get(hoverId) : null;
  if (!view || view.destroyed || !view.art || view.art.destroyed || !view.parent) return;
  const { PIXI } = engine;
  const glow = new PIXI.Container();
  const art = view.art;
  if (art.texture && art.anchor && art.scale) {
    // A warm outline: the piece's own art eight times, two px out each way, made one light colour.
    for (const [ox, oy] of [[-2, 0], [2, 0], [0, -2], [0, 2], [-2, -2], [2, -2], [-2, 2], [2, 2]]) {
      const s = new PIXI.Sprite(art.texture);
      s.anchor.copyFrom(art.anchor);
      s.scale.copyFrom(art.scale);
      s.x = art.x + ox;
      s.y = art.y + oy;
      glow.addChild(s);
    }
    if (PIXI.ColorMatrixFilter) {
      if (!glowFilter) {
        glowFilter = new PIXI.ColorMatrixFilter();
        glowFilter.matrix = [0, 0, 0, 0, 1, 0, 0, 0, 0, 0.92, 0, 0, 0, 0, 0.62, 0, 0, 0, 1, 0];
      }
      glow.filters = [glowFilter];
    } else {
      for (const s of glow.children) s.tint = 0xfff1b0;
    }
  } else {
    // #1453: PIXI.Graphics art (such as Portrait Snap Frames) has no texture/anchor; outline its local bounds in warm gold.
    const b = typeof art.getLocalBounds === 'function' ? art.getLocalBounds() : null;
    if (!b || !(b.width > 0 && b.height > 0)) return;
    const bx = Number.isFinite(b.x) ? b.x : (Number(b.minX) || 0);
    const by = Number.isFinite(b.y) ? b.y : (Number(b.minY) || 0);
    const g = new PIXI.Graphics();
    g.roundRect((art.x || 0) + bx - 2, (art.y || 0) + by - 2, b.width + 4, b.height + 4, 4)
      .stroke({ width: 3, color: 0xfff1b0, alpha: 0.95 });
    glow.addChild(g);
  }
  glow.alpha = 0.95;
  glow.x = view.x;
  glow.y = view.y;
  glow.zIndex = view.zIndex - 0.5;
  glow.eventMode = 'none';
  view.parent.addChild(glow);
  scene.hoverGlow = glow;
}

// --- swatch preview (HandOfDecorator startPreviewingSwatch: the swatch shows on its target first)

function redrawPreview(engine) {
  const bg = scene?.background;
  if (!bg?.redraw) return;
  if (stamping && stampHover) {
    const preview = { ...decor, walls: [...(decor.walls || [])] };
    const labTier = testerLabUnlockedTier(engine);
    const seg = stampHover.kind === 'wall' && stampHover.center ? { segment: stampHover.segment } : {};
    let res;
    if (inBogApartment()) {
      // I571: the preview's pods are its own copy, so a look shown is never kept.
      if (decor.bogPodStyles) preview.bogPodStyles = JSON.parse(JSON.stringify(decor.bogPodStyles));
      res = applyBogSwatch(preview, scene?.bogStyle || activeBogStyleNow(), bogPaintScope, stamping.kind, stamping.key, { ...seg, podId: stampHover.podId || null, includeLab: labTier >= 1, labTier });
    } else {
      res = setHomeTexture(preview, stamping.kind, stamping.key, { ...seg, includeLab: labTier >= 1, labTier });
    }
    bg.redraw(res.ok ? preview : null);
    engine.setData('homeSwatchPreview', res.ok ? `${stamping.kind}:${stamping.key}${res.segment != null ? `@${res.segment}` : ''}` : '');
    return;
  }
  bg.redraw(null);
  engine.setData('homeSwatchPreview', '');
}

// --- Storage Display Boxes take what is dragged onto them (DECOPOLISH, Austin 2026-11-02: "Doesn't
// look like I can place items on these storage boxes"). The original: a box has no plats (bag_furniture_sdb.js
// getFurnitureBaseGeo 1033-1041: plats null, and none of its 47 styles has one), so nothing rests on it;
// it shows one kind of thing inside it, stocked by its deposit verb, a drop target ("is_drop_target",
// drop_tip "Deposit", drop_ok_code 624-636) the client kept in Decoration Mode (DragVO.as
// findDragTargetForStack 133-138: "NOT DOING THIS NO MORE SO WE CAN DRAG TO SDBs IN DECO MODE"). A
// stack set down in the room goes in too (valid_items 668-690, the handler's target_itemstack_tsid
// from the location 718-741). The remake puts in the whole stack dragged (the original asked how
// many, drop_many), and a box that will not take it says why instead of letting it fall to the floor
// behind (the original simply was not a target there).


/**
 * What the Display rule needs to know of a class (displayRefusal). #996: a quest item that is its
 * finished quest's reward (the Ancestral Paperweight after Carry That Weight II) is not blocked.
 */
function displayMeta(cls, engine, n = 1) {
  const tags = ITEM_CATALOG[cls]?.tags || [];
  // drop_ok_code's takeable_drop_conditions: a quest item, no_drop. #1091 (Austin 2026-12-08): elements go
  // in, as before v0.98.0 (ours: Glitch's element_base canDrop refused them; inventions sdb-elements).
  const blocked = (tags.includes('quest-item') || tags.includes('no_drop')) && !displayQuestReward(cls, engine?.questState?.completed);
  // #1055: what the copies going in keep of their own that a box cannot (js/box-copies.js boxLoses).
  return { bag: isBagClass(cls), blocked, loses: boxLoses(engine, cls, n) };
}

/** The Storage Display Box under a room point (the front-most), or null. */
function displayBoxAt(point) {
  if (!point) return null;
  for (const item of renderOrder(decor).reverse()) {
    if (item.classTsid !== 'bag_furniture_sdb') continue;
    const b = furnitureBounds(item);
    if (point.x >= b.x && point.x <= b.x + b.w && point.y >= b.y && point.y <= b.y + b.h) return item;
  }
  return null;
}

/** A drag over a box: { box, refusal } (refusal null when it takes `cls`), or null off every box. */
function displayDropAt(engine, point, cls) {
  const box = displayBoxAt(point);
  return box ? { box, refusal: displayRefusal(box, cls, displayMeta(cls, engine)) } : null;
}

/** Light the box a drag is over: green with the drop tip when it takes it, else red with why not. */
function drawDisplayTarget(engine, hit) {
  if (scene?.sdbMarker && !scene.sdbMarker.destroyed) scene.sdbMarker.destroy({ children: true });
  if (scene) scene.sdbMarker = null;
  if (!hit || !scene) {
    engine.setData('homeDisplayTarget', '');
    return;
  }
  const { PIXI } = engine;
  const b = furnitureBounds(hit.box);
  const ok = !hit.refusal;
  const color = ok ? 0x8fe388 : 0xff8f7a;
  const g = new PIXI.Container();
  g.zIndex = 9999;
  g.eventMode = 'none';
  const ring = new PIXI.Graphics();
  ring.roundRect(b.x - 5, b.y - 5, b.w + 10, b.h + 10, 8).stroke({ width: 3, color, alpha: 1 });
  ring.roundRect(b.x - 5, b.y - 5, b.w + 10, b.h + 10, 8).fill({ color, alpha: 0.14 });
  // #1255: a tip, a world label: left out of a Snap.
  const tip = makeWorldLabel(PIXI, { text: ok ? DISPLAY_TEXT.dropTip : hit.refusal.msg, style: {
    fontFamily: WORLD_FONT_FAMILY, fontSize: 12, fontWeight: '700', fill: 0xffffff,
    stroke: { color: 0x3b2a1f, width: 3 }, align: 'center', wordWrap: true, wordWrapWidth: 180,
  } });
  anchorBottomCentre(tip, 'text');
  tip.x = b.x + b.w / 2;
  tip.y = b.y - 9;
  g.addChild(ring, tip);
  g.x = roomX0();
  engine.entityLayer.addChild(g);
  scene.sdbMarker = g;
  engine.setData('homeDisplayTarget', `${hit.box.id}:${ok ? 'ok' : hit.refusal.reason}`);
}

function clearDisplayTarget(engine) {
  drawDisplayTarget(engine, null);
}

// --- #1017 (Austin 2026-12-05): a trophy dropped on a trophy case goes in its next open slot. Ours:
// Glitch's case took trophies only through its Open (bag_trophycase_base verbs.open); arranging stays
// there (home-storage-feature openTrophyCase). Carried in Decoration Mode (placeAtPointer): from the
// tray (furniture storage, or the pack's count: trophies take no pack slot, pack-slots.js takesNoSlot,
// so the tray is where a pack trophy is dragged from) or set out in the room; into any trophy case,
// every style, in the house, a Tower floor or the apartment. Anything else let go over a case lands as
// before, told only trophies go in.

/** The trophy case a piece `cls` let go at room point `at` falls on (js/old-house-storage.js trophyCaseAtDrop), or null. */
function caseAtDrop(cls, at, exclude = null, upgradeId = '') {
  if (!at || !cls || isTrophyCaseClass(cls)) return null;
  const { h } = furnitureSize(cls, upgradeId);
  return trophyCaseAtDrop(at, h, renderOrder(decor).reverse(), furnitureBounds, { exclude, rise: caseDropRise(cls, h) });
}

/** A case's name as the room shows it. */
function caseName(row) {
  const label = furnitureDef(row.classTsid)?.label || 'Trophy Case';
  return pieceLabel(row, label) || label;
}

/**
 * Puts trophy `cls` in case `row`'s next open slot (caseDropPlan), through the case's own put
 * (home-storage-feature homeCaseFill: casePut from furniture storage, saved and redrawn, as Open does;
 * online the save carries it, as it carries Open's). Where it comes from: `moveId` a trophy set out in
 * the room (picked up into storage first), `from` 'pack' the pack's count, else furniture storage, or
 * the pack when storage has none (as placeFurniture takes it).
 * Returns { ok, slot, msg } or a refusal { ok: false, reason, msg }.
 */
function fillCase(engine, row, cls, { moveId = null, from = null } = {}) {
  const plan = caseDropPlan(row, cls, { decorating: mode === 'decorate' });
  let res = plan;
  if (plan.ok) {
    const label = furnitureDef(cls)?.label || nameOfItem(cls);
    const stored = Number(decor.storage?.[cls]) || 0;
    if (moveId != null) {
      const up = pickUpFurniture(decor, moveId);
      if (!up.ok) res = up;
    } else if (from === 'pack' || stored <= 0) {
      if (countItem(engine.inv, cls) <= 0) res = { ok: false, reason: 'none', msg: `You don't have a ${label} to put on show.` };
      else {
        removeItem(engine.inv, cls, 1);
        decor.storage[cls] = (Number(decor.storage[cls]) || 0) + 1;
        engine.refreshPack?.();
      }
    }
    if (res.ok) {
      const put = engine.query?.('homeCaseFill', row.id, cls, engine) ?? casePut(decor, row, cls);
      res = put?.ok ? { ok: true, reason: 'trophycase', slot: put.slot, msg: CASE_DROP_TEXT.put(label, caseName(row)) } : put || { ok: false, reason: 'not_case' };
    }
  }
  engine.setData('homeCaseDrop', res.ok ? `${row.id}:${res.slot}:${cls}` : `refused:${row.id}:${res.reason || ''}`);
  if (res.ok) {
    engine.pushActivity?.(res.msg);
    if (moveId != null) renderFurniture(engine);
    renderBar(engine);
    engine.save?.();
  }
  return res;
}

/** Lights the case a trophy is carried over: gold with the drop tip when it goes in, red with why not (full). */
function drawCaseTarget(engine, row, plan, cls = '') {
  clearCaseTarget();
  if (!row || !plan || plan.reason === 'not_trophy' || !scene) {
    engine.setData('homeCaseTarget', '');
    return;
  }
  const { PIXI } = engine;
  const b = caseDropBox(furnitureBounds(row), cls ? caseDropRise(cls, furnitureSize(cls).h) : undefined);
  const color = plan.ok ? 0xffd76a : 0xff8f7a;
  const g = new PIXI.Container();
  g.zIndex = 9999;
  g.eventMode = 'none';
  g.label = 'home-case-target';
  const ring = new PIXI.Graphics();
  ring.roundRect(b.x - 5, b.y - 5, b.w + 10, b.h + 10, 8).stroke({ width: 3, color, alpha: 1 });
  ring.roundRect(b.x - 5, b.y - 5, b.w + 10, b.h + 10, 8).fill({ color, alpha: 0.12 });
  // #1255: a tip, a world label: left out of a Snap.
  const tip = makeWorldLabel(PIXI, { text: plan.ok ? CASE_DROP_TEXT.dropTip : plan.msg, style: {
    fontFamily: WORLD_FONT_FAMILY, fontSize: 12, fontWeight: '700', fill: 0xffffff,
    stroke: { color: 0x3b2a1f, width: 3 }, align: 'center', wordWrap: true, wordWrapWidth: 220,
  } });
  // Under the case: a case hangs high on the wall, where the Decoration Mode banner covers what is over it.
  tip.anchor.set(0.5, 0);
  tip.x = b.x + b.w / 2;
  tip.y = b.y + b.h + 9;
  g.addChild(ring, tip);
  g.x = roomX0();
  engine.entityLayer.addChild(g);
  scene.caseMarker = g;
  engine.setData('homeCaseTarget', `${row.id}:${plan.ok ? `ok:${plan.slot}` : plan.reason}`);
}

function clearCaseTarget(engine = null) {
  if (scene?.caseMarker && !scene.caseMarker.destroyed) scene.caseMarker.destroy({ children: true });
  if (scene) scene.caseMarker = null;
  engine?.setData?.('homeCaseTarget', '');
}

/**
 * Put `count` of a pack class in a box (the Display button's deposit, the dragged stack's count).
 * #515: `ds` (js/drag-stack.js) is the stack dragged: it gives the units, not the first of its class.
 */
function depositInBox(engine, box, cls, count, ds = null) {
  const n = Math.min(Math.max(1, Math.floor(Number(count) || 1)), Number(engine.inv[cls]) || 0);
  const refusal = displayRefusal(box, cls, displayMeta(cls, engine, Math.max(1, n)));
  if (refusal) return { ok: false, ...refusal };
  if (!n) return { ok: false, reason: 'missing', msg: 'That stack is no longer in your pack.' };
  if (ds) takeDragged(engine, ds, n);
  // #922: a tool goes in with its own wear (the dragged one is last now, js/drag-stack.js takeDragged);
  // #1055: and each copy with its own words.
  const leaving = leavingStack(engine, cls, n);
  const result = displayDeposit(decor, engine.inv, box.id, cls, n, { points: leaving.points, tags: leaving.tags });
  if (result.ok) {
    engine.refreshPack();
    engine.playSound?.('ITEM_DROP', { volume: 0.45 });
    renderFurniture(engine);
    renderBar(engine);
    engine.save();
  }
  return result;
}

// --- pack items onto shelves and tables (HandOfDecorator startWithItemFromPack, dropItemFromPackOnTargetPlatform)

function packDropTarget(engine, e, what = packDrag || placeDrag) {
  const p = toRoom(worldPoint(engine, e));
  // G1303 (#669): a machine stands on the floor, at the pointer's x (HandOfDecorator.as 1673-1690 sent the
  // floor point under the pointer; features/home-machines-feature.js packDrop sets it down there).
  // Over the back yard that is the yard's ground (home-machines.js machineGroundY).
  if (what?.machine && inHouse() && p.x < 0) return { x: p.x, y: BACK_YARD_GROUND_Y, on: null };
  if (what?.machine) return { x: p.x, y: INTERIOR.floorY, on: null };
  // A thing that stands itself up at the pointer's x (standsItself) is drawn on the ground it will stand on.
  if (what?.stands) return { x: p.x, y: standsAtY(engine, what.classTsid, p.x + roomX0()), on: null };
  // The back yard is part of the house's location (can_decorate held there too): a stack let go over it
  // lands on the yard's ground under the pointer, not on the house's nearest floor.
  return stackSpotAt(p, { classTsid: what?.classTsid || '' });
}

/**
 * Whether a pack class goes down as a working thing standing on the ground, never on a shelf: the Crafty Bot, and the
 * Magic Sticks, collectors and feeder while they can be placed here (their Place is greyed when they can't, and
 * then a stick is an ordinary stack: features/animal-husbandry-feature.js packDrop).
 */
function standsItself(engine, cls) {
  if (cls === CRAFTYBOT.CLASS) return true;
  if (!MAGIC_STICKS[cls] && !REMOTE_MACHINES[cls]) return false;
  return Boolean(engine.packVerbsFor?.(cls)?.some((v) => v.id === 'place' && v.enabled));
}

/** The ground such a thing stands on at world `x`, as its own feature reads it. */
function standsAtY(engine, cls, x) {
  if (cls === CRAFTYBOT.CLASS) return inHouse() && x < roomX0() ? BACK_YARD_GROUND_Y : engine.groundY;
  const y = engine.player?.y ?? engine.groundY;
  return nearestSurfaceY(engine.platforms, x, y) ?? y;
}

/**
 * How a dragged pack stack goes down in the room when it is not a plain stack: a home machine or the folded Machine
 * Stand (#781) by its own rules (G1303, dropMachineAtPointer), or a thing that stands itself up (standsItself).
 */
function landsHow(engine, st) {
  if (isPlaceableClass(st.cls)) return { machine: true, copy: Number.isInteger(st.copy) ? st.copy : null };
  return standsItself(engine, st.cls) ? { stands: true } : {};
}

/**
 * Where a stack set down at room point `p` rests: the back yard's ground under it (yardDropSpot), a
 * one-floor house's walkable roof (roofDropSpot), the attic's floor (atticDropSpot, a house floor),
 * else a shelf, table or the floor (I468: across the four floor depth bands for bags and Gift Boxes in Decorate).
 */
function stackSpotAt(p, { classTsid = '', band = '' } = {}) {
  const floorBands = mode === 'decorate' && isFloorDepthBag(classTsid);
  const bogStyle = inBogApartment() ? (scene?.bogStyle || activeBogStyleNow()) : null;
  const spot = (inHouse() ? yardDropSpot(p.x, roomX0()) : null) ||
    (houseFloorHere() != null ? roofDropSpot(p.x, p.y, scene?.background?.room, interiorWidth(decor)) || atticDropSpot(p.x, p.y, scene?.background?.room, interiorWidth(decor)) : null) ||
    stackSurfaceAt(decor, p.x, p.y, { floorBands, ...(bogStyle ? { bogStyle } : {}) });
  const y0 = bogStyle ? roomY0() : 0;
  let out = y0 && spot ? { ...spot, y: spot.y + y0 } : spot;
  const cleanBand = !floorBands ? cleanStackBand(band) : '';
  if (cleanBand && out && out.on == null && !out.yard && !out.roof && !out.attic && !out.builtInShelf && cleanBand in PLAT_DEPTH) {
    out = { ...out, y: out.y + PLAT_DEPTH[cleanBand], band: cleanBand };
  }
  return out;
}

/** #1151: how far from a walkable roof's left end and right end (or closing feature's face) a stack set on it keeps. */
export const ROOF_DROP_EDGE = 24;

/**
 * #1151 (ours, inventions house-roof-walk): where a stack let go over a one-floor house's walkable roof
 * lands, or null when the house has no roof line or the pointer is under it (the attic cavity below falls
 * to atticDropSpot). Matches the plat rule (HandOfDecorator.as 102, PLAT_UNDER_ALLOWANCE): a pointer on or
 * above `room.roofY` (up to PLAT_UNDER_ALLOWANCE below it) rests on `roofY`, kept ROOF_DROP_EDGE inside the
 * roof's left end (past ROOF_LINE_START, so settleStackY always holds it) and left of a roof top's closing
 * feature (`room.roofTop.end.x`) or the room's right end. Room x and y. PURE.
 */
export function roofDropSpot(roomX, roomY, room, roomW) {
  const y = Number(room?.roofY);
  const x = Number(roomX);
  const w = Number(roomW);
  if (!Number.isFinite(y) || !Number.isFinite(x) || !Number.isFinite(Number(roomY)) || !Number.isFinite(w)) return null;
  if (Number(roomY) > y + PLAT_UNDER_ALLOWANCE || x < 0 || x > w) return null;
  const endX = Number(room?.roofTop?.end?.x);
  const right = Number.isFinite(endX) ? Math.min(w, endX) : w;
  const minX = ROOF_DROP_EDGE;
  const maxX = right - ROOF_DROP_EDGE;
  if (!(maxX >= minX)) return null;
  return { x: Math.round(Math.max(minX, Math.min(maxX, x))), y, on: null, roof: true };
}

/**
 * #762: where a stack let go over the attic lands in Decoration Mode, or null when the point is under
 * its floor. Glitch sealed the attic from players but not from the decorator: "You can drag and drop
 * items into the attic straight from your inventory" (forum, May 2012). A stack let go falls to the
 * first plat that holds items under the pointer, a plat up to PLAT_UNDER_ALLOWANCE over it counting
 * (HandOfDecorator.as 102, calculateTargetPlatformLineForRegStackFromPt): the attic's floor
 * (homes_rebuild_attic 1605-1611, item perm null) when the pointer is over it; under it, the ceiling
 * (item perm 1) lets the stack through to the room. Kept inside the end walls (76 px). Room x and y,
 * `room` the room's pieces (home-wallpaper.js roomPieces: atticFloorY on a house floor). PURE.
 */
export function atticDropSpot(roomX, roomY, room, roomW) {
  const y = Number(room?.atticFloorY);
  const x = Number(roomX);
  const w = Number(roomW);
  if (!Number.isFinite(y) || !Number.isFinite(x) || !Number.isFinite(Number(roomY)) || !(w > 2 * INTERIOR.endCapW)) return null;
  if (Number(roomY) > y + PLAT_UNDER_ALLOWANCE || x < 0 || x > w) return null;
  return { x: Math.round(Math.max(INTERIOR.endCapW, Math.min(w - INTERIOR.endCapW, x))), y, on: null, attic: true };
}

/** How far from the yard's far end and from the foot of the house's ramp a stack set down in the yard keeps. */
export const YARD_DROP_EDGE = 24;

/**
 * Where a pack stack let go over the back yard lands, or null when the point is over the house (room x 0
 * and on: its own floor, stackSurfaceAt). The yard runs left of the house, room x -yardW..0, and its ground
 * is BACK_YARD_GROUND_Y; the stack falls to that ground under the pointer, as a stack let go in the air
 * falls to the line under it (takeable_drop, HandOfDecorator.as dropItemFromPackOnTargetPlatform), kept
 * YARD_DROP_EDGE off the yard's far end and the ramp up into the house. Room x. PURE.
 */
export function yardDropSpot(roomX, yardW) {
  const w = Number(yardW);
  const x = Number(roomX);
  if (!(w > YARD_DROP_EDGE * 2) || !Number.isFinite(x) || x >= 0) return null;
  return { x: Math.round(Math.max(-w + YARD_DROP_EDGE, Math.min(-YARD_DROP_EDGE, x))), y: BACK_YARD_GROUND_Y, on: null, yard: true };
}

function drawPackMarker(engine, target, what = packDrag) {
  if (scene?.packMarker && !scene.packMarker.destroyed) scene.packMarker.destroy({ children: true });
  if (scene) scene.packMarker = null;
  // An apartment or treehouse takes no machine (home-machines-feature where): the drop says so, so nothing is promised.
  if (what?.machine && (inApartment() || inTreehouse())) target = null;
  // QA: where the marker stands (world x, y), '' when none.
  engine?.setData?.('homePackMark', target && what && scene ? `${Math.round(target.x + roomX0())},${Math.round(target.y)}` : '');
  if (!target || !what || !scene) return;
  const { PIXI } = engine;
  const g = new PIXI.Container();
  g.zIndex = 95;
  // A machine, stick or collector as it will stand there (its own feature's picture), at its own size.
  const stood = what.machine || what.stands ? engine.query?.('stoodPicture', what.classTsid, engine) : null;
  // The stack as it will lie there (js/world-art.js: its count's state at its own size).
  const iconUrl = ITEM_CATALOG[what.classTsid]?.icon || `assets/sprites/icons/${what.classTsid}.webp`;
  const art = worldArtFor(what.classTsid, what.count, iconUrl);
  const icon = stood || new PIXI.Sprite(textureFromUrl(art?.url || iconUrl));
  const w = art?.w || WORLD_ART_FALLBACK_MAX;
  const h = art?.h || WORLD_ART_FALLBACK_MAX;
  if (!stood) {
    standOnFeet(icon);
    icon.width = w;
    icon.height = h;
  }
  const rot = cleanStackRotation(what?.rot);
  if (rot) {
    icon.rotation = (rot * Math.PI) / 180;
    if (Math.abs(rot) >= 45) {
      icon.y = -Math.round((w * 0.45) * Math.abs(Math.sin(icon.rotation)));
    }
  }
  // #1891: on a top, as far forward as it will be drawn there.
  if (Math.abs(rot) < 45 && !stood) icon.y = topDropAt({ on: target.on, y: target.y }, art);
  if (what?.flip === true) icon.scale.x = -Math.abs(icon.scale.x || 1);
  icon.alpha = 0.85;
  const line = new PIXI.Graphics();
  line.roundRect(-26, -2, 52, 5, 2.5).fill({ color: 0xfff1b0, alpha: 0.95 });
  g.addChild(line, icon);
  g.x = target.x + roomX0();
  g.y = target.y;
  engine.entityLayer.addChild(g);
  scene.packMarker = g;
}

/**
 * #730 (G1333, Austin 2026-11-26): ours. While a machine is dragged, a faint mark at your Glitch's feet
 * (a floor ring and an outline your height; the avatar is hidden in Decoration Mode, setAvatarHidden):
 * the spot the 200 px between machines is measured from (home-machines-feature placeFromPack `from`).
 * Gone when the drag ends (js/home-stack-marks.js drawStandMark).
 */
function drawStandMarker(engine, show) {
  const p = engine?.player;
  if (!show || !scene || inApartment() || inTreehouse() || !p || !Number.isFinite(p.x) || !Number.isFinite(p.y)) {
    if (scene?.standMarker && !scene.standMarker.destroyed) scene.standMarker.destroy({ children: true });
    if (scene) scene.standMarker = null;
    engine?.setData?.('homeStandMark', '');
    return;
  }
  if (!scene.standMarker || scene.standMarker.destroyed || scene.standMarker.parent !== engine.entityLayer) {
    if (scene.standMarker && !scene.standMarker.destroyed) scene.standMarker.destroy({ children: true });
    const g = drawStandMark(engine.PIXI);
    g.zIndex = 94;
    engine.entityLayer.addChild(g);
    scene.standMarker = g;
  }
  scene.standMarker.x = p.x;
  scene.standMarker.y = p.y;
  engine.setData('homeStandMark', `${Math.round(p.x - roomX0())}`);
}

function endPackDrag(engine) {
  packDrag = null;
  lastClient = null;
  edgeSince = 0;
  drawPackMarker(engine, null);
  drawStandMarker(engine, false);
  clearDisplayTarget(engine);
  if (placing?.from === 'pack' && !drag) cancelCarry(engine);
  engine.setData('homeDrag', '');
}

/**
 * G1303 (#669, Austin 2026-11-25): a machine dragged from the pack is set down at the pointer's x on this
 * floor, in Decoration Mode or out of it (HandOfDecorator.as dropItemFromPackOnTargetPlatform 1673-1690 sent the floor
 * point under the pointer); features/home-machines-feature.js packDrop measures the 200 px from where you stand.
 */
function dropMachineAtPointer(engine, was, e) {
  const target = packDropTarget(engine, e, was);
  const res = engine.dropPackStackAt?.(was.classTsid, 1, target.x + roomX0(), target.y, { pointer: true, copy: was.copy });
  if (!res?.ok) engine.playSound?.('CLICK_FAILURE', { volume: 0.4 });
  engine.setData('homeDropLast', res?.ok ? `machine:${was.classTsid}:${Math.round(target.x)}` : `refused:${res?.reason || ''}`);
}

/**
 * R9 (G967): Decoration Mode's drop (a pack stack onto a shelf, a table, a box or the floor; furniture
 * placed where it is let go) is a target of the drop registry (js/drop-targets.js): the mouse and the
 * touch lift both reach it. It asks before players, plots and things (DragVO.as 147: no gifts while
 * decorating), and in Decorate it takes every point of the room.
 */
const decorateTarget = (engine) => ({
  id: 'home-decorate',
  order: 30,
  scope: gameCanvas,
  start(d) {
    const st = d.stack;
    // G1303 (#669): a machine (a pack tool here) is dragged into the room too, and set down where it is let go;
    // #781 (reopened): the folded Machine Stand too (machine_stand.js place: takeable_drop where it is let go).
    // #1140: bags drag onto furniture too, as Glitch's decorator refused only furniture (HandOfDecorator.as 1639-1654).
    // Tools too: Glitch refused only furniture there and set every other stack down under the pointer.
    if (st.from !== 'pack' || mode !== 'decorate' || scene?.room !== 'interior' || scene.construction) return;
    // #515: the stack dragged is the one that goes (HandOfDecorator.as 527: startWithItemFromPack(dragged_itemstack.tsid)).
    packDrag = { classTsid: st.cls, count: Math.max(1, Math.floor(Number(st.count) || 1)), furniture: Boolean(FURNITURE_CATALOG[st.cls]), ds: draggedStack(engine, st), ...(st.bag ? { bag: st.bag } : {}), ...landsHow(engine, st) };
    if (packDrag.furniture) {
      beginPlacing(engine, st.cls, 'pack');
      carryBy = 'pointer';
    }
    const { machine } = packDrag;
    engine.setData('homeDrag', `pack:${st.cls}:`);
    if (machine) drawStandMarker(engine, true);
  },
  over(d, at) {
    if (!packDrag || mode !== 'decorate') return null;
    const e = { clientX: at.x, clientY: at.y };
    lastClient = { x: at.x, y: at.y };
    if (packDrag.furniture) {
      pointer = { ...worldPoint(engine, e), inside: true };
      updateGhost(engine);
      return { ok: true };
    }
    if (packDrag.machine) {
      drawPackMarker(engine, packDropTarget(engine, e));
      drawStandMarker(engine, true);
      engine.setData('homeDrag', `pack:${packDrag.classTsid}:machine`);
      return { ok: true };
    }
    const hit = displayDropAt(engine, toRoom(worldPoint(engine, e)), packDrag.classTsid);
    drawDisplayTarget(engine, hit);
    drawPackMarker(engine, hit ? null : packDropTarget(engine, e));
    engine.setData('homeDrag', `pack:${packDrag.classTsid}:${hit ? 'sdb' : 'room'}`);
    return { ok: true };
  },
  leave() {
    drawPackMarker(engine, null);
    clearDisplayTarget(engine);
  },
  drop(d, at) {
    if (!packDrag || mode !== 'decorate') return;
    const e = { clientX: at.x, clientY: at.y };
    const was = packDrag;
    if (was.furniture) {
      pointer = { ...worldPoint(engine, e), inside: true };
      packDrag = null;
      // The furniture dragged is the piece placed (furniture has no copies of its own: a mark that lapses if it is refused).
      markDragged(engine, was.ds, 1, { wait: DRAG_TAKE_SOON_MS });
      const res = placeAtPointer(engine, toRoom(pointer));
      engine.setData('homeDropLast', res?.ok ? 'placed' : `refused:${res?.reason || ''}`);
      endPackDrag(engine);
      return;
    }
    if (was.machine) {
      endPackDrag(engine);
      dropMachineAtPointer(engine, was, e);
      return;
    }
    const hit = displayDropAt(engine, toRoom(worldPoint(engine, e)), was.classTsid);
    const count = was.ds ? draggedCount(engine, was.ds) : was.count;
    if (hit) {
      endPackDrag(engine);
      const res = depositInBox(engine, hit.box, was.classTsid, count, was.ds);
      if (!res.ok) {
        if (res.msg) engine.toast(res.msg);
        engine.playSound?.('CLICK_FAILURE', { volume: 0.4 });
      }
      engine.setData('homeDropLast', res.ok ? `display:${was.classTsid}:${hit.box.id}` : `refused:${res.reason || ''}`);
      return;
    }
    const target = packDropTarget(engine, e);
    endPackDrag(engine);
    // The dragged stack is the one set down, with its own wear and words (game.js dropPackStackAt beforeRemove).
    // On the floor it is a drop like any other: shared online at your own home (takeable.js 179-198).
    const res = engine.dropPackStackAt?.(was.classTsid, count, target.x + roomX0(), target.y, packDropOpts(engine, was, target));
    if (!res?.ok) {
      if (res?.msg) engine.toast(res.msg);
      engine.playSound?.('CLICK_FAILURE', { volume: 0.4 });
    } else {
      settleRoomStacks(engine);
      // Once a visit: how to move it or take it back (Austin 2026-11-01). Not for what a feature
      // put down itself (res.own: the Crafty Bot is no stack; it comes back by its own pick up).
      if (!stackHintShown && !res.own) {
        stackHintShown = true;
        engine.toast(BUILDER_TEXT.stackHint, 4200);
      }
    }
    engine.setData('homeDropLast', res?.ok ? `stack:${was.classTsid}:${target.on ?? (target.yard ? 'yard' : target.roof ? 'roof' : target.attic ? 'attic' : 'floor')}` : `refused:${res?.reason || ''}`);
    if (res?.ok) engine.setData('homeDropAt', `${Math.round(target.x + roomX0())},${Math.round(target.y)}`);
  },
  end() {
    if (packDrag) endPackDrag(engine);
  },
});

// --- #470: a pack stack dragged onto a Storage Display Box outside Decorate goes in it too. The
// original took the drop any time (bag_furniture_sdb.js verbs.deposit 611-633: is_drop_target,
// drop_ok_code; conditions 638-640: in a home only its owner), so at home, in your own
// house, the box is a drop target as it is in Decoration Mode. R9 (G967): a target of the drop
// registry like the rest, so the touch lift reaches it; it takes only a drop over a box.

let boxDrag = null; // { classTsid, count, ds } a pack stack dragged while not decorating (ds: js/drag-stack.js)

/** Whether a drag outside Decorate may go into a box here: your own house, its rooms drawn. */
function boxDropHere(engine) {
  if (mode === 'decorate' || !scene || scene.room !== 'interior' || scene.construction) return false;
  const ctx = engine.homeContext?.();
  return Boolean(ctx?.inHome && ctx.room === 'interior');
}

function endBoxDrag(engine) {
  boxDrag = null;
  clearDisplayTarget(engine);
}

const boxTarget = (engine) => ({
  id: 'home-display-box',
  order: 45,
  scope: gameCanvas,
  start(d) {
    const st = d.stack;
    boxDrag = st.from === 'pack' && st.cls && !st.bag && boxDropHere(engine) ? { classTsid: st.cls, count: Math.max(1, Math.floor(Number(st.count) || 1)), ds: draggedStack(engine, st) } : null;
  },
  over(d, at) {
    if (!boxDrag || !boxDropHere(engine)) return null;
    const hit = displayDropAt(engine, toRoom(worldPoint(engine, { clientX: at.x, clientY: at.y })), boxDrag.classTsid);
    drawDisplayTarget(engine, hit);
    return hit ? { ok: !hit.refusal } : null;
  },
  leave() {
    if (boxDrag) clearDisplayTarget(engine);
  },
  drop(d, at) {
    if (!boxDrag || !boxDropHere(engine)) return;
    const was = boxDrag;
    const hit = displayDropAt(engine, toRoom(worldPoint(engine, { clientX: at.x, clientY: at.y })), was.classTsid);
    endBoxDrag(engine);
    if (!hit) return;
    // #515: the dragged stack goes in (bag_furniture_sdb.js deposit took the itemstack dropped).
    const res = depositInBox(engine, hit.box, was.classTsid, draggedCount(engine, was.ds) || was.count, was.ds);
    if (!res.ok) {
      if (res.msg) engine.toast(res.msg);
      engine.playSound?.('CLICK_FAILURE', { volume: 0.4 });
    }
    engine.setData('homeDropLast', res.ok ? `display:${was.classTsid}:${hit.box.id}` : `refused:${res.reason || ''}`);
  },
  end() {
    if (boxDrag) endBoxDrag(engine);
  },
});

// --- G1192: outside Decorate, in your own house, a pack stack let go in the room is set down on the
// shelf, table or floor under the pointer. The original's can_decorate held in your own interior and
// tower (WorldModel.as 59, location.js 2699-2706), and with it a pack drag placed the stack on the plat
// under the pointer whether or not you were decorating (HandOfDecorator.as 536-543, the pack drag handler;
// LocationInputHandler.as 591-597 dropItemFromPackOnTargetPlatform, the whole stack). Tools and machines too:
// takeable.js 164-171 put any stack at drop_x, drop_y. A machine keeps its own rules (dropMachineAtPointer):
// its fuel, never a loose stack, 200 px from the others measured from where you stand. The things that
// take the stack ask first (DragVO.as findDragTargetForStack): players, a box, a thing in the room.

let placeDrag = null; // { classTsid, count, ds } a pack stack dragged in your own house while not decorating

function endPlaceDrag(engine) {
  placeDrag = null;
  lastClient = null;
  edgeSince = 0;
  drawPackMarker(engine, null);
  drawStandMarker(engine, false);
}

const placeTarget = (engine) => ({
  id: 'home-place',
  order: 62,
  scope: gameCanvas,
  start(d) {
    const st = d.stack;
    // #1140: bags too (HandOfDecorator.as 538-545, 1639-1654: refused only furniture).
    placeDrag = st.from === 'pack' && st.cls && !FURNITURE_CATALOG[st.cls] && boxDropHere(engine)
      ? { classTsid: st.cls, count: Math.max(1, Math.floor(Number(st.count) || 1)), ds: draggedStack(engine, st), ...(st.bag ? { bag: st.bag } : {}), ...landsHow(engine, st) }
      : null;
  },
  over(d, at) {
    if (!placeDrag || !boxDropHere(engine)) return null;
    // The view scrolls while it is held at an edge (tickDecorPan).
    lastClient = { x: at.x, y: at.y };
    drawPackMarker(engine, packDropTarget(engine, { clientX: at.x, clientY: at.y }), placeDrag);
    if (placeDrag.machine) drawStandMarker(engine, true);
    engine.setData('homeDrag', `place:${placeDrag.classTsid}`);
    return { ok: true };
  },
  leave() {
    if (!placeDrag) return;
    drawPackMarker(engine, null);
    drawStandMarker(engine, false);
    lastClient = null;
    edgeSince = 0;
  },
  drop(d, at) {
    if (!placeDrag || !boxDropHere(engine)) return;
    const was = placeDrag;
    const target = packDropTarget(engine, { clientX: at.x, clientY: at.y });
    endPlaceDrag(engine);
    if (was.machine) {
      dropMachineAtPointer(engine, was, { clientX: at.x, clientY: at.y });
      return;
    }
    const count = was.ds ? draggedCount(engine, was.ds) : was.count;
    const res = engine.dropPackStackAt?.(was.classTsid, count, target.x + roomX0(), target.y, packDropOpts(engine, was, target));
    if (!res?.ok) {
      if (res?.msg) engine.toast(res.msg);
      engine.playSound?.('CLICK_FAILURE', { volume: 0.4 });
    } else settleRoomStacks(engine);
    engine.setData('homeDropLast', res?.ok ? `place:${was.classTsid}:${target.on ?? (target.yard ? 'yard' : target.roof ? 'roof' : target.attic ? 'attic' : 'floor')}` : `refused:${res?.reason || ''}`);
    if (res?.ok) engine.setData('homeDropAt', `${Math.round(target.x + roomX0())},${Math.round(target.y)}`);
  },
  end() {
    if (placeDrag) endPlaceDrag(engine);
  },
});

/**
 * How a pack stack set down at `target` (packDropTarget) goes down (game.js dropPackStackAt): the
 * dragged stack gives it (#515), and on the floor, with no piece under it, it is a drop like any other,
 * shared online at your own home (G1190): Glitch's takeable_drop set house_lock only when the plat under
 * the stack was a piece's (items/include/takeable.js 179-198). The server's answer takes it from the
 * dragged stack (markDragged).
 */
function packDropOpts(engine, was, target) {
  const into = sharedLikeAt(engine, { id: '', classTsid: was.classTsid, count: 1 }, target);
  return {
    beforeRemove: (n) => takeDragged(engine, was.ds, n),
    // #1136 (ours, inventions attic-owner-only; Austin 2026-12-10): attic stacks stay owner-only like furniture.
    // #1411: built-in Bog Apartment wall shelves also hold owner-locked decor stacks.
    floor: target?.on == null && !target?.attic && !target?.builtInShelf,
    beforeShare: (n) => markDragged(engine, was.ds, n),
    // R57: on a piece it is that piece's from the start (game.js restingStackY keeps it at its height).
    ...(target?.on != null ? { on: target.on } : {}),
    // #1140: a dragged bag names its exact bag key (#1086).
    ...(was?.bag ? { bag: was.bag } : {}),
    // What a feature sets down itself (a Magic Stick, a collector) stands where it was let go.
    pointer: true,
    // The dragged one of a class whose copies differ (a worn tool, a Firefly Jar): its own wear goes with it.
    copy: draggedCopy(engine, was),
    // Set on a like shared stack it joins it (drops.go "Merging"); beside one, on its own
    // (HandOfDecorator.as shouldMerge 1656-1670 sent no_merge unless dropped directly on a stack).
    ...(into ? { into } : { merge: false }),
  };
}

/** The dragged copy's place among its class's now, found by what it holds (js/copy-picks.js), or null. */
function draggedCopy(engine, was) {
  return was?.ds?.pick ? pickRanks(engine.toolState, was.classTsid, was.ds.pick)[0] ?? null : null;
}

/**
 * The like stack on the shared floor (G1190) a stack set on the floor at `target` lands on, or null: its
 * id. The same rule as a save stack's (js/world-items.js likeStackAt: its class, 12 px, below its
 * pile, no stack limit at home); a class whose copies keep their own stack never joins (js/tools.js keepsOwnStack).
 */
function sharedLikeAt(engine, row, target) {
  if (!row || !target || target.on != null || target.attic || target.builtInShelf || isPosedStack(row) || keepsOwnStack(row.classTsid)) return null;
  // A drop still shown before its answer counts too (pend-<n>, features/drops-mp-feature.js): the drop set
  // on it joins its real stack once that is down.
  const shared = roomStacks(engine).filter((s) => s.shared && /^(?:drop-[0-9a-f]{16}|pend-\d+)$/.test(String(s.id))).map((s) => ({ ...s, shared: false }));
  return likeStackAt(shared, { ...row, shared: false }, target.x + roomX0(), null, undefined, target.y)?.id || null;
}

/** The home's drop targets (registered once; registering again replaces them with this engine). */
let dropTargetsEngine = null;
function wireDropTargets(engine) {
  if (dropTargetsEngine === engine) return;
  dropTargetsEngine = engine;
  registerDropTarget(decorateTarget(engine));
  registerDropTarget(pourTarget(engine));
  registerDropTarget(boxTarget(engine));
  registerDropTarget(placeTarget(engine));
}

// --- stacks set down in the room: select, drag to move, drag onto the pack to pick up
// (HandOfDecorator.as startWithItemFromLocation 1250-1323: in Decoration Mode any stack you can
// pick up is dragged like furniture; dropFromLocationOnTargetPlatform 1445-1620 sets it down on the
// plat under the pointer, as main.js doModifyItem 4873-4910 does, at home only; endWithItemFromLocation
// 1325-1404 and the pack take one dropped on them back, as the item's own Pick up does.)

let stackCarry = null; // { id } a stack carried after its Move button, set down by the next click
let stackHintShown = false;

/** This room's own dropped-stack records, the owner's decor (live: the save's, js/ground-stacks.js). */
function roomStackRows(engine) {
  return ownGroundRows(engine);
}

/**
 * R50 (G1224, #655): every stack on this room's floor, the save's own and online the ones dropped
 * here for everyone (G1190, the server's: `shared`). Decoration Mode selects, moves and stacks both,
 * as HandOfDecorator.as startWithItemFromLocation 1250-1323 dragged any stack you could pick up.
 */
/** #1413 (I333): whether a dropped stack carries an own-home pose or floor depth band. */
function isPosedStack(row) {
  return Boolean(row && (cleanStackRotation(row.rot) !== 0 || row.flip === true || cleanStackBand(row.band)));
}

/** #1413 (I333): floor depth band kept when moving `row` to `target` (cleared off the indoor floor). */
function movedStackBand(target, row) {
  return target.on == null && !target.attic && !target.builtInShelf && !target.yard && !target.roof
    ? cleanStackBand(target.band ?? row?.band)
    : '';
}

/** #1413 (I333): room floor line (world y) under `row` for Back/Walk depth toggling. */
function stackFloorY(row) {
  const bogStyle = inBogApartment() ? (scene?.bogStyle || activeBogStyleNow()) : null;
  if (bogStyle) {
    const room = placementRoom(decor, bogStyle, { x: Number(row?.x) - roomX0(), y: Number(row?.y) - roomY0() });
    if (Number.isFinite(room?.floorY)) return room.floorY + roomY0();
  }
  return INTERIOR.floorY + roomY0();
}

/** #1413 (I333): whether a selected stack sits on the indoor floor and may toggle Back/Walk depth. */
function canStackDepth(row) {
  if (!row || row.on != null || row.builtInShelf || row.attic) return false;
  if (inHouse() && Number(row.x) < roomX0()) return false;
  const room = scene?.background?.room;
  if (room?.atticFloorY != null && Number(row.y) <= Number(room.atticFloorY) + PLAT_UNDER_ALLOWANCE) return false;
  if (room?.roofY != null && Number(row.y) <= Number(room.roofY) + PLAT_UNDER_ALLOWANCE) return false;
  return true;
}

function roomStacks(engine) {
  // R57 (#728): a shared stack the server keeps off the floor (under it, or over it from before the
  // floor moved) is shown on it (game.js restingStackY draws it there, walk-surface.js restingStackYAt);
  // a move in Decoration Mode then sets it down where it is dragged to, as any other.
  const lines = scene?.background?.platformsScreen;
  const x0 = roomX0();
  const y0 = roomY0();
  const roomW = interiorWidth(decor);
  return groundStacks(engine).map((row) => {
    if (!row.shared || row.on != null) return row;
    if (row.float === true) {
      const fy = Math.round(restingStackYAt(lines, Number(row.x), Number(row.y), { place: 'room', floats: true }));
      return !Number.isFinite(fy) || fy === row.y ? row : { ...row, y: fy };
    }
    if (isFloorBandStack(row, { floorY: INTERIOR.floorY + y0, x0, roomW }) && hasFloorLineAt(lines, Number(row.x), INTERIOR.floorY + y0)) return row;
    const y = Math.round(restingStackYAt(lines, Number(row.x), Number(row.y), { place: 'room', floats: floatsWhereDropped(row.classTsid) }));
    return !Number.isFinite(y) || y === row.y ? row : { ...row, y };
  });
}

function stackRow(engine, id) {
  return roomStacks(engine).find((row) => row.id === id) || null;
}

/** A stack's drawn box in world px (js/world-art.js: its art at its own size, bottom centre on its point). */
function stackBox(row) {
  const iconUrl = ITEM_CATALOG[row.classTsid]?.icon || `assets/sprites/icons/${row.classTsid}.webp`;
  const art = worldArtFor(row.classTsid, row.count, iconUrl);
  const rawW = art?.w || WORLD_ART_FALLBACK_MAX;
  const rawH = art?.h || WORLD_ART_FALLBACK_MAX;
  const flat = Math.abs(cleanStackRotation(row?.rot)) >= 45;
  const w = flat ? rawH : rawW;
  const h = flat ? rawW : rawH;
  const drop = flat ? 0 : topDropAt(row, art);
  return { x: row.x - w / 2, y: row.y - h + drop, w, h };
}

/** #1891: how far in front of its line a stack at world y `at.y` on piece `at.on` is drawn (home-decor.js stackTopDrop). */
function topDropAt(at, art) {
  return at?.on == null || !art?.depth ? 0 : stackTopDrop(placedItem(decor, at.on), Number(at.y) - roomY0(), art.depth);
}

/** The stack under a world point (front-most floor depth band, then last drawn first), or null. */
function stackAt(engine, p) {
  const rows = roomStacks(engine);
  const floorY = INTERIOR.floorY + roomY0();
  const rankOf = (row) => {
    if (!row || row.on != null) return 2;
    const explicitBand = cleanStackBand(row.band);
    if (explicitBand) return explicitBand === 'bookshelf' ? 0 : explicitBand === 'chair' ? 1 : explicitBand === 'front' ? 3 : 2;
    if (!isFloorDepthBag(row.classTsid)) return 2;
    const b = floorBandOfY(row.y, { floorY });
    return b === 'bookshelf' ? 0 : b === 'chair' ? 1 : b === 'front' ? 3 : 2;
  };
  let best = null;
  let bestRank = -1;
  for (let i = rows.length - 1; i >= 0; i -= 1) {
    const row = rows[i];
    const b = stackBox(row);
    if (p.x >= b.x - 6 && p.x <= b.x + b.w + 6 && p.y >= b.y - 6 && p.y <= b.y + b.h + 4) {
      const rank = rankOf(row);
      if (!best || rank > bestRank) {
        best = row;
        bestRank = rank;
      }
    }
  }
  return best;
}

// --- #1074: things a feature set down in your own room (a Giant Icon, a Garden Gnome): one hook
// (features' homePlacedThings) so Decoration Mode and a press-and-drag outside it move them as stacks.
// Glitch kept both as pickupable stacks in the location (icon_*.js and npc_garden_gnome.js
// keys_in_location p: pickup, Item.as 417), so HandOfDecorator.as dragged them like any stack, in
// Decoration Mode (startWithItemFromLocation 1250-1323) and out of it (locDragStartHandler 551-558),
// onto the plat under the pointer, furniture tops included (956-967). Each stays its feature's row
// (#867: an Icon never turns back into a stack that could be lost or doubled); only x, y and `on`
// (the piece it rests on, as a stack's) change here, and the feature saves. The owner's save is what
// visitors read (Neighbours::iconRows, gnomeRows; js/home-live.js tells them it changed).

/**
 * The things set down in the room on show, your own only: { featureId, id, label, classTsid, row
 * (the feature's live record: world x, y, on), target, box() (world px), moved(engine), pickUp?(engine) }.
 */
function placedThings(engine) {
  if (!scene || scene.room !== 'interior' || typeof engine?.collect !== 'function') return [];
  return engine.collect('homePlacedThings', engine).filter((t) => t?.row && t.id && typeof t.moved === 'function' && typeof t.box === 'function');
}

const thingKey = (t) => `${t.featureId}:${t.id}`;

function findThing(engine, key) {
  return placedThings(engine).find((t) => thingKey(t) === key) || null;
}

/** The thing under a world point (the last listed first), or null. */
function thingAt(engine, p) {
  const list = placedThings(engine);
  for (let i = list.length - 1; i >= 0; i -= 1) {
    const b = list[i].box();
    if (b && p.x >= b.x - 4 && p.x <= b.x + b.w + 4 && p.y >= b.y - 4 && p.y <= b.y + b.h + 4) return list[i];
  }
  return null;
}

/** Set a thing down where `p` (room px) lands: the same surfaces a stack takes (stackSpotAt). */
function moveThing(engine, key, p) {
  const t = findThing(engine, key);
  if (!t) return { ok: false, reason: 'gone' };
  const target = stackSpotAt(p);
  t.row.x = Math.round(target.x + roomX0());
  t.row.y = Math.round(target.y);
  if (target.on != null) t.row.on = target.on;
  else delete t.row.on;
  t.moved(engine);
  engine.playSound?.('ITEM_DROP', { volume: 0.45 });
  engine.setData('homeThingLast', `moved:${key}:${target.on ?? 'floor'}`);
  return { ok: true, target };
}

/**
 * #1074: where something let down at world (x, y) in this room comes to rest, as a stack would (the
 * plat under it, a table top or shelf included; else the floor or the yard's ground): { x, y, on } in
 * world px, or null outside a room (the caller keeps its own rule there).
 */
function restSpotAt(x, y) {
  if (!scene || scene.room !== 'interior' || !Number.isFinite(Number(x)) || !Number.isFinite(Number(y))) return null;
  const t = stackSpotAt({ x: Number(x) - roomX0(), y: Number(y) - roomY0() });
  return { x: Math.round(t.x + roomX0()), y: Math.round(t.y), on: t.on ?? null };
}

// --- #1777 (ours, report: "their containers are much larger than the outlines of the pieces"): one pick in
// Decorate over everything in the room. The piece whose picture is under the pointer, the front one first;
// a click on the selected one goes to the piece behind it, which a drag then holds even with others in front.

const sameHit = (a) => (b) => Boolean(a) && Boolean(b) && a.kind === b.kind && a.id === b.id;

/** The piece reached by clicking through or by [ and ]: a press where it is keeps hold of it. */
let gripped = null;
/** What the last press found, for the hint and the click through: { hits, at }. */
let lastHits = { hits: [], at: 0 };

function stackSprite(engine, id) {
  return (engine.interactables || []).find((t) => t.worldItemId === id)?.sprite || null;
}

/** Everything under a world point in Decorate, front first: [{ kind: 'thing' | 'stack' | 'furniture', id }]. */
function decorHitsAt(engine, p, { touch = false } = {}) {
  const layer = scene?.furnitureLayer;
  const r = toRoom(p);
  const inside = (b, q, pad) => Boolean(b) && q.x >= b.x - pad && q.x <= b.x + b.w + pad && q.y >= b.y - pad && q.y <= b.y + b.h + pad;
  const all = [
    ...placedThings(engine).filter((t) => inside(t.box(), p, 4)).map((t) => ({ kind: 'thing', id: thingKey(t), art: t.target?.sprite })),
    ...roomStacks(engine).filter((s) => inside(stackBox(s), p, 6)).map((s) => ({ kind: 'stack', id: s.id, art: stackSprite(engine, s.id) })),
    ...renderOrder(decor).filter((i) => inside(furnitureBounds(i), r, 0)).map((i) => ({ kind: 'furniture', id: i.id, art: scene?.furnitureViews?.get(i.id)?.art })),
  ];
  // The room's own pick by rectangles: things, then dropped items, then furniture.
  const thing = thingAt(engine, p);
  const stack = thing ? null : stackAt(engine, p);
  const piece = thing || stack ? null : furnitureAt(r);
  const boxed = thing ? { kind: 'thing', id: thingKey(thing) } : stack ? { kind: 'stack', id: stack.id } : piece ? { kind: 'furniture', id: piece.id } : null;
  const solid = all.length > 1 && layer?.toGlobal ? solidFrontFirst(all, layer.toGlobal({ x: r.x, y: r.y }), (h) => h.art).map(({ kind, id }) => ({ kind, id })) : [];
  if (!solid.length) return boxed ? [boxed] : [];
  // A fingertip is wider than a small thing's picture: it still takes the thing it is on first.
  if (touch && (thing || stack) && solid[0].kind === 'furniture') return [boxed, ...solid.filter((h) => !sameHit(boxed)(h))];
  return solid;
}

/** What a press takes: the gripped piece where it is under the pointer, else the front one. */
function decorPickAt(engine, p, opts) {
  const hits = decorHitsAt(engine, p, opts);
  const held = gripped && sameHit(gripped)(selected) ? hits.find(sameHit(gripped)) : null;
  return { hits, pick: held || hits[0] || null };
}

/** A still click on the piece that was already selected: the one behind it is selected instead. */
function clickThrough(engine, hits) {
  const next = nextBehind(hits, sameHit(selected));
  if (!next) return false;
  clearPicked();
  closeStackCount(engine);
  selected = { kind: next.kind, id: next.id };
  gripped = { ...selected };
  drawStackSelection(engine);
  renderFurniture(engine);
  renderBar(engine);
  syncFloating(engine, true);
  publish(engine);
  return true;
}

/** The hint in a selected piece's actions while something stands behind it where it was clicked. */
function behindHint() {
  return lastHits.hits.length > 1 && lastHits.hits.some(sameHit(selected)) ? THINGS_TEXT.behind : '';
}

/** The things set on a piece rest on it as it stands now; a piece gone, they fall (settleStacks). */
function settlePlacedThings(engine) {
  const things = placedThings(engine);
  if (!things.length) return 0;
  const was = things.map((t) => `${t.row.x},${t.row.y},${t.row.on ?? ''}`);
  settleStacks(decor, things.map((t) => t.row), roomX0(), roomY0());
  let moved = 0;
  things.forEach((t, i) => {
    if (`${t.row.x},${t.row.y},${t.row.on ?? ''}` === was[i]) return;
    if (t.row.on == null) delete t.row.on;
    moved += 1;
    t.moved(engine);
  });
  return moved;
}

/** A thing dragged: the marker shows where it will rest, or the pack lights up (its Pick up). */
function moveThingDrag(engine, e) {
  lastClient = { x: e.clientX, y: e.clientY };
  const t = findThing(engine, drag.id);
  const toPack = Boolean(t?.pickUp) && overPack(e.clientX, e.clientY);
  drag.over = toPack ? 'tray' : overCanvas(e) ? 'room' : null;
  document.getElementById('pack-bar')?.classList.toggle('is-drop-target', toPack);
  // #1538: with Nudgery II it takes the grid and the guides (not with Alt).
  const at = drag.over === 'room' && t ? arrangeThingPoint(engine, t, toRoom(worldPoint(engine, e))) : null;
  const target = at ? stackSpotAt(at.p) : null;
  arrangeLive = { ...arrangeLive, lines: at?.lines || [] };
  drawArrangeLive(engine);
  drawPackMarker(engine, target, t ? { classTsid: t.classTsid, count: 1 } : null);
  engine.setData('homeDrag', `thing:${drag.id}:${drag.over || ''}`);
}

function endThingDrag(engine, e, cancelled) {
  const was = drag;
  drag = null;
  lastClient = null;
  edgeSince = 0;
  drawPackMarker(engine, null);
  document.getElementById('pack-bar')?.classList.remove('is-drop-target');
  engine.setData('homeDrag', '');
  if (arrangeLive.lines.length) clearArrangeLive(engine);
  if (cancelled || !was) return null;
  const t = findThing(engine, was.id);
  if (!t) return null;
  if (t.pickUp && overPack(e.clientX, e.clientY)) return t.pickUp(engine);
  if (!overCanvas(e)) return null;
  // #1538: in Decorate the move is one undo entry, and it lands on the grid or a guide as it showed.
  const start = mode === 'decorate' ? captureArrange(engine, 'furniture') : null;
  const res = moveThing(engine, was.id, arrangeThingPoint(engine, t, toRoom(worldPoint(engine, e))).p);
  if (start && res?.ok) commitArrange(engine, start);
  if (mode === 'decorate' && selected?.kind === 'thing') {
    drawStackSelection(engine);
    syncFloating(engine, true);
  }
  return res;
}

/**
 * #1185 (Austin 2026-12-11): a stack on a shelf inside a piece (a Bookcase's middle shelf, the Wine
 * Cabinet's glass shelf) is drawn inside the opening, so the piece's side posts and the shelf over it
 * stand in front of it, and it reads as in the bookcase, not stuck on its front. The piece is one
 * picture, so the stack's sprite is cut to the opening (home-decor.js shelfClipAt, measured by
 * tools/shelf-lines/build.mjs): a mask child in the sprite's own units, kept in step if the sprite's
 * size changes (a pack icon sized when it loads). A top, a hearth and the desk's riser draw as before.
 * Returns whether it was cut. Canvas data homeShelfClips counts the stacks cut.
 */
function clipShelfStack(engine, spr, stack) {
  if (!spr || !stack || stack.on == null || !scene?.furnitureLayer || scene.room !== 'interior') return false;
  const x0 = roomX0();
  const clip = shelfClipAt(placedItem(decor, stack.on), Number(stack.x) - x0, Number(stack.y));
  if (!clip) return false;
  const { PIXI } = engine;
  const mask = new PIXI.Graphics();
  mask.label = 'shelf-clip';
  const draw = () => {
    const sx = spr.scale.x || 1;
    const sy = spr.scale.y || 1;
    mask.clear().rect((clip.left + x0 - spr.x) / sx, (clip.top - spr.y) / sy, (clip.right - clip.left) / sx, (clip.bottom - clip.top) / sy).fill(0xffffff);
    mask.drawnAt = `${spr.x},${spr.y},${sx},${sy}`;
  };
  draw();
  spr.addChild(mask);
  spr.mask = mask;
  spr.shelfClip = clip;
  spr.onRender = () => {
    if (mask.destroyed) return;
    if (mask.drawnAt !== `${spr.x},${spr.y},${spr.scale.x || 1},${spr.scale.y || 1}`) draw();
  };
  shelfClips += 1;
  engine.setData?.('homeShelfClips', String(shelfClips));
  return true;
}
let shelfClips = 0;

/** Every stack in the room rests on what holds it now (js/home-decor.js settleStacks). */
function settleRoomStacks(engine) {
  if (!scene?.furnitureLayer || scene.room !== 'interior') return 0;
  settlePlacedThings(engine);
  if (!ownGroundState(engine)) return 0;
  const rows = roomStackRows(engine);
  // R57: what is on a piece rests on it as it stands now; everything else settles onto the floor under it.
  const y0 = roomY0();
  const moved = settleStacks(decor, rows, roomX0(), y0) + settleStacksOntoFloor(rows, scene.background?.platformsScreen, decor, roomX0(), y0);
  if (moved) engine.droppedItemsChanged?.();
  return moved;
}

function itemName(row) {
  const label = nameOfItem(row.classTsid);
  return row.count > 1 ? `${label} × ${row.count}` : label;
}

/** The yellow outline round the selected stack. */
function drawStackSelection(engine) {
  if (scene?.stackSel && !scene.stackSel.destroyed) scene.stackSel.destroy();
  if (scene) scene.stackSel = null;
  drawThingSelection(engine);
  drawBuiltinSelection(engine);
  const row = selected?.kind === 'stack' && mode === 'decorate' ? stackRow(engine, selected.id) : null;
  if (!row || !scene) return;
  const b = stackBox(row);
  const g = selectionOutline(engine.PIXI, b);
  g.zIndex = 96;
  g.eventMode = 'none';
  engine.entityLayer.addChild(g);
  scene.stackSel = g;
}

/** #1538: the outline round the selected thing, fainter round the other picked things. */
function drawThingSelection(engine) {
  for (const g of scene?.thingSel || []) if (g && !g.destroyed) g.destroy();
  if (scene) scene.thingSel = [];
  if (!scene || mode !== 'decorate' || selected?.kind !== 'thing') return;
  const group = pickedThingsNow(engine);
  for (const key of group.length ? group : [selected.id]) {
    const b = findThing(engine, key)?.box();
    if (!b) continue;
    const g = selectionOutline(engine.PIXI, b);
    g.zIndex = 96;
    g.eventMode = 'none';
    if (key !== selected.id) g.alpha = 0.75;
    engine.entityLayer.addChild(g);
    scene.thingSel.push(g);
  }
  engine.setData('homeThingSelected', group.length ? group.join(',') : selected.id);
}

function selectStack(engine, id) {
  closeStackCount(engine);
  selected = id ? { kind: 'stack', id } : null;
  drawStackSelection(engine);
  renderFurniture(engine);
  renderBar(engine);
}

/** Over the pack (the Pack tab) or the decorate tray: a stack dropped there goes back in the pack. */
function overPack(clientX, clientY) {
  if (ui?.builder?.trayHit?.(clientX, clientY)) return true;
  const r = typeof document !== 'undefined' ? document.getElementById('pack-bar')?.getBoundingClientRect?.() : null;
  return Boolean(r?.width) && clientX >= r.left && clientX <= r.right && clientY >= r.top && clientY <= r.bottom;
}

/**
 * The like stack a stack moved to `target` (stackSurfaceAt) joins, or null (#593): one of its class on
 * the same shelf, table or floor, where it lands (js/world-items.js likeStackAt). A class whose copies
 * each keep their own stack never joins (js/tools.js keepsOwnStack), as its pack drop does not.
 */
function moveJoins(engine, row, target) {
  if (!row || !target || keepsOwnStack(row.classTsid)) return null;
  // On the floor online it joins a like stack on the shared floor (drops.go "Merging").
  const onShared = sharedLikeAt(engine, row, target);
  if (onShared) return stackRow(engine, onShared);
  // A shared stack set down here becomes the owner's own (claimShared), so it joins as one of theirs would.
  return likeStackAt(roomStackRows(engine), row.shared ? { ...row, shared: false } : row, target.x + roomX0(), target.on, undefined, target.y);
}

/**
 * Set a stack down where `p` (room px) lands: on the shelf or table under it, else the floor. Onto a
 * like stack there it joins it (#593), as the original's move did: Decoration Mode sent the move as
 * itemstack_modify without no_merge when it landed on one (HandOfDecorator.as shouldMerge 1656-1670;
 * main.js doModifyItem 4855-4866 puts it into position merging), as a pack drop there merges too.
 */
function moveStack(engine, id, p) {
  const row = stackRow(engine, id);
  if (!row) return { ok: false, reason: 'gone' };
  closeStackCount(engine);
  // I468 / #1413: an x-only move keeps a floor-band bag, Gift Box, or banded item's chosen depth band (matching #1148).
  const keepBandY = p?.y == null && isFloorBandStack(row, { floorY: INTERIOR.floorY + roomY0(), x0: roomX0(), roomW: interiorWidth(decor) }) ? row.y : p?.y;
  const target = stackSpotAt(keepBandY != null ? { ...p, y: keepBandY } : p, { classTsid: row.classTsid, band: cleanStackBand(row.band) });
  const into = moveJoins(engine, row, target);
  if (row.shared) return claimShared(engine, row, target, into);
  // Floor stacks share unless on furniture, attic (#1136), built-in shelf (#1411), or posed/banded (#1413).
  const nextBand = movedStackBand(target, row);
  const posed = isPosedStack(row) || Boolean(nextBand);
  const locked = target.on != null || Boolean(target.attic) || Boolean(target.builtInShelf) || posed;
  if (!locked) {
    const shared = shareOwnStack(engine, row, target, sharedLikeAt(engine, row, target));
    if (shared) return shared;
  }
  const joined = into ? mergeDroppedStacks(ownGroundState(engine), groundKey(engine), id, into.id, locked ? { decor: true } : {}) : null;
  if (!joined?.ok || joined.left) {
    // Moved (or, its like stack full, what did not fit stays in it: its class's stackmax).
    row.x = target.x + roomX0();
    row.y = target.y;
    if (target.on != null) row.on = target.on;
    else delete row.on;
    if (nextBand) row.band = nextBand;
    else delete row.band;
    // G1224: set on a piece, in the attic (#1136), or posed/banded (#1413), it is the owner's decor (locked,
    // the site's floor move leaves it); unposed on the room floor it is not.
    if (locked) row.decor = true;
    else delete row.decor;
  }
  engine.droppedItemsChanged?.();
  engine.playSound?.('ITEM_DROP', { volume: 0.45 });
  if (joined?.ok) {
    engine.setData('homeStackLast', `merged:${id}:${into.id}:${target.on ?? 'floor'}`);
    if (!joined.left) id = into.id;
  } else engine.setData('homeStackLast', `moved:${id}:${target.on ?? 'floor'}`);
  selected = { kind: 'stack', id };
  drawStackSelection(engine);
  renderBar(engine);
  return { ok: true, target, ...(joined?.ok ? { merged: into.id } : {}) };
}

/**
 * One of the owner's own stacks (the save's) moved onto the floor at their own home online: it goes to
 * the shared floor at `target` (game.js shareOwnStack), unlocked, as Glitch's move took house_lock off a
 * stack set on the floor (main.js doModifyItem 4852-4890). Null when it stays the owner's own (solo,
 * offline, a stack the shared floor can't carry): the caller moves it in the save. A full pack refuses.
 */
function shareOwnStack(engine, row, target, into = null) {
  if (typeof engine.shareOwnStack !== 'function') return null;
  const res = engine.shareOwnStack(row.id, target.x + roomX0(), target.y, into ? { into } : { merge: false });
  if (res?.ok) {
    engine.playSound?.('ITEM_DROP', { volume: 0.45 });
    engine.setData('homeStackLast', `shared:${row.id}:floor`);
    selected = null;
    drawStackSelection(engine);
    renderBar(engine);
    return { ok: true, target, shared: row.id };
  }
  if (res?.reason === 'full') {
    engine.toast(BUILDER_TEXT.shareNeedsRoom);
    engine.playSound?.('CLICK_FAILURE', { volume: 0.4 });
    engine.setData('homeStackLast', `refused:${row.id}:full`);
    return { ok: false, reason: 'full' };
  }
  return null;
}

/**
 * R50 (G1224, #655): a stack dropped here for everyone (G1190) moved by the owner in Decoration Mode
 * becomes their decor, locked to them as what they set on furniture was (house_lock, takeable.js
 * 179-198): drops-mp-feature claimSharedStack asks the server for all of it, and the site's answer
 * sets it down at `target` in the owner's save, joining the like stack `into` there (#593). It never
 * passes through the pack (#473: a full pack would split it); until the answer it stays where it was.
 */
function claimShared(engine, row, target, into, pose = null) {
  // As Glitch: the floor is everyone's (takeable.js 29-44); what the owner sets on furniture (house_lock
  // 179-198), in the attic (#1136), or poses/bands (#1413) is locked to them. Moved unposed along the
  // room floor it stays shared (doModifyItem moved any stack in the house, main.js 4852-4890): the server
  // moves it, onto a like stack there too.
  const rot = cleanStackRotation(pose && 'rot' in pose ? pose.rot : row?.rot);
  const flip = Boolean(pose && 'flip' in pose ? pose.flip : row?.flip);
  const band = target.on == null && !target.attic && !target.builtInShelf && !target.yard && !target.roof
    ? cleanStackBand(pose && 'band' in pose ? pose.band : (target.band ?? row?.band))
    : '';
  const posed = rot !== 0 || flip || Boolean(band);
  if (target.on == null && !target.attic && !target.builtInShelf && !posed) return moveSharedOnFloor(engine, row, target);
  const res = engine.query?.('claimSharedStack', row.id, {
    tsid: groundKey(engine),
    x: target.x + roomX0(),
    y: target.y,
    on: target.on ?? null,
    into: into?.id ?? null,
    ...(rot ? { rot } : {}),
    ...(flip ? { flip: true } : {}),
    ...(band ? { band } : {}),
  }, engine);
  if (!res?.ok) {
    if (res?.msg) engine.toast(res.msg);
    engine.playSound?.('CLICK_FAILURE', { volume: 0.4 });
    engine.setData('homeStackLast', `refused:${row.id}:${res?.reason || 'shared'}`);
    return { ok: false, reason: res?.reason || 'shared' };
  }
  engine.setData('homeStackLast', `claiming:${row.id}:${target.on ?? 'floor'}`);
  selected = null;
  drawStackSelection(engine);
  renderBar(engine);
  return { ok: true, target, claiming: row.id };
}

/**
 * A shared stack moved along the owner's floor in Decoration Mode: drops-mp-feature moveSharedStack asks
 * the server, which moves it for everyone (drops.go moveFrame), joining the like shared stack it was set
 * on. Until the answer it stays where it was.
 */
function moveSharedOnFloor(engine, row, target) {
  const into = sharedLikeAt(engine, row, target);
  const res = engine.query?.('moveSharedStack', row.id, { x: target.x + roomX0(), y: target.y, into }, engine);
  if (!res?.ok) {
    if (res?.msg) engine.toast(res.msg);
    engine.playSound?.('CLICK_FAILURE', { volume: 0.4 });
    engine.setData('homeStackLast', `refused:${row.id}:${res?.reason || 'shared'}`);
    return { ok: false, reason: res?.reason || 'shared' };
  }
  engine.setData('homeStackLast', `moving:${row.id}:floor${into ? `:${into}` : ''}`);
  selected = null;
  drawStackSelection(engine);
  renderBar(engine);
  return { ok: true, target, moving: row.id, ...(into ? { merged: into } : {}) };
}

/**
 * Back in the pack, by the item's own Pick up (game.js pickupDroppedWorldItem: a full pack refuses, and
 * what doesn't fit stays down). The last argument is how many were chosen; a stack dragged onto the pack goes whole.
 * What is left stays selected, to take more of it.
 */
function pickUpStack(engine, id, count = Infinity) {
  closeStackCount(engine);
  const ok = Boolean(engine.pickUpDroppedStack?.(id, count));
  engine.setData('homeStackLast', ok ? `picked:${id}` : `refused:${id}`);
  if (!stackRow(engine, id)) selected = null;
  drawStackSelection(engine);
  renderBar(engine);
  publish(engine);
  return ok;
}

/**
 * A stack set down in the room dragged onto a Storage Display Box goes in it whole, straight from the
 * floor: verbs.deposit's handler (bag_furniture_sdb.js 718-741) locks the stack in the location
 * (apiLockStack target_itemstack_tsid) and adds it to the box, never through the pack. #473: going
 * through the pack's Pick up capped it at the pack's free room (13 emblems, stackmax 1, moved and the
 * rest stayed down). The dropped stacks and the box each see one move; the ledger counts both
 * (LedgerMath holdings: droppedItems and a placed row's display). A stack shared with the street, or
 * a bag or named stack, still goes by its own Pick up. A box that will not take it says why.
 */
function stackIntoBox(engine, id, hit) {
  const row = stackRow(engine, id);
  if (!row) return { ok: false, reason: 'gone' };
  if (hit.refusal) {
    engine.toast(hit.refusal.msg);
    engine.playSound?.('CLICK_FAILURE', { volume: 0.4 });
    engine.setData('homeStackLast', `refused:${id}:${hit.refusal.reason}`);
    return { ok: false, ...hit.refusal };
  }
  const cls = row.classTsid;
  let res;
  if (!row.shared && !row.contents?.length && !row.name && engine.takeDroppedStack) {
    const taken = engine.takeDroppedStack(id);
    if (!taken?.ok) {
      if (taken?.msg) engine.toast(taken.msg);
      engine.setData('homeStackLast', `refused:${id}:${taken?.reason || 'gone'}`);
      return { ok: false, reason: taken?.reason || 'gone' };
    }
    res = displayDeposit(decor, { [cls]: taken.count }, hit.box.id, cls, taken.count, { points: taken.points, tags: taken.tags });
    if (res.ok) {
      engine.playSound?.('ITEM_DROP', { volume: 0.45 });
      renderFurniture(engine);
      renderBar(engine);
      engine.save();
    }
  } else if (row.shared) {
    // R50: a stack dropped here for everyone is the server's: its Pick up brings it to the pack when
    // the site says it moved (drops-mp-feature), and from there it goes in the box like any other.
    const ok = Boolean(engine.pickUpDroppedStack?.(id));
    engine.setData('homeStackLast', ok ? `picking:${id}` : `refused:${id}:pack`);
    if (selected?.kind === 'stack') selected = null;
    drawStackSelection(engine);
    publish(engine);
    return ok ? { ok: true, reason: 'pack' } : { ok: false, reason: 'pack' };
  } else {
    const had = Number(engine.inv[cls]) || 0;
    if (!engine.pickUpDroppedStack?.(id)) {
      engine.setData('homeStackLast', `refused:${id}:pack`);
      return { ok: false, reason: 'pack' };
    }
    const got = (Number(engine.inv[cls]) || 0) - had;
    res = got > 0 ? depositInBox(engine, hit.box, cls, got) : { ok: false, reason: 'missing' };
  }
  if (selected?.kind === 'stack') selected = null;
  drawStackSelection(engine);
  engine.setData('homeStackLast', res.ok ? `display:${id}:${hit.box.id}` : `refused:${id}:${res.reason || ''}`);
  publish(engine);
  return res;
}

/**
 * The How many open on the selected stack's Pick up: { id, count, chooser }. The original had no such
 * button, its chooser came with the verb (InteractionMenuController.as 976-985): this asks as that does,
 * starting on the whole stack (game.js openPickupCount). Dragging onto the pack still takes it all.
 */
let stackCount = null;

function closeStackCount(engine) {
  if (!stackCount) return;
  stackCount = null;
  engine.setData('homeStackCount', '');
}

/** Pick up pressed: how many, when it is more than one and the pack has room for any; else at once. */
function askStackCount(engine, row) {
  const max = engine.pickUpCountAsked?.(row.id) || 0;
  if (!max) return pickUpStack(engine, row.id);
  const id = row.id;
  const backToActions = () => {
    closeStackCount(engine);
    syncFloating(engine, true);
    ui?.builder?.pop?.querySelector('[data-home-stack="pickup"]')?.focus({ preventScroll: true });
    publish(engine);
  };
  const say = (n) => engine.setData('homeStackCount', `${id}:${n}:${max}`);
  const chooser = createCountChooser(document, {
    title: pickupCountTitle(row.classTsid),
    max,
    kind: 'pickup',
    verb: 'Pick up',
    hook: 'stack-count',
    back: 'Back',
    change: say,
    confirm: (n) => {
      pickUpStack(engine, id, n);
      ui?.builder?.pop?.querySelector('[data-home-stack="pickup"]')?.focus({ preventScroll: true });
    },
    cancel: backToActions,
  });
  stackCount = { id, count: row.count, chooser };
  say(chooser.count);
  syncFloating(engine, true);
  chooser.focus();
  return null;
}

/** #1413 (I333): rotate/lean, flip, or toggle Back/Walk floor depth on the selected stack in own Homes Decorate mode. */
function runStackAction(engine, action) {
  if (selected?.kind !== 'stack' || mode !== 'decorate') return null;
  const row = stackRow(engine, selected.id);
  if (!row) return { ok: false, reason: 'gone' };
  if (action === 'depth' && !canStackDepth(row)) return { ok: false, reason: 'surface' };
  closeStackCount(engine);
  if (row.shared) {
    let nextY = row.y;
    const pose = {
      rot: cleanStackRotation(row.rot),
      flip: row.flip === true,
      band: cleanStackBand(row.band),
    };
    if (action === 'rotate') pose.rot = nextStackRotation(pose.rot);
    else if (action === 'flip') pose.flip = !pose.flip;
    else if (action === 'depth') {
      const toBack = pose.band !== 'bookshelf';
      const fy = stackFloorY(row);
      pose.band = toBack ? 'bookshelf' : '';
      nextY = toBack ? fy + PLAT_DEPTH.bookshelf : fy;
    }
    const target = { x: row.x - roomX0(), y: nextY, on: row.on ?? null, ...(pose.band ? { band: pose.band } : {}) };
    return claimShared(engine, row, target, null, pose);
  }
  const live = roomStackRows(engine).find((r) => r.id === row.id) || row;
  if (action === 'rotate') {
    const next = nextStackRotation(live.rot);
    if (next) live.rot = next;
    else delete live.rot;
  } else if (action === 'flip') {
    if (live.flip === true) delete live.flip;
    else live.flip = true;
  } else if (action === 'depth') {
    const fy = stackFloorY(live);
    if (live.band === 'bookshelf') {
      delete live.band;
      live.y = fy;
    } else {
      live.band = 'bookshelf';
      live.y = fy + PLAT_DEPTH.bookshelf;
    }
  } else {
    return null;
  }
  if (isPosedStack(live) || live.on != null) live.decor = true;
  engine.droppedItemsChanged?.();
  engine.playSound?.('ITEM_DROP', { volume: 0.35 });
  engine.setData('homeStackLast', `${action}:${live.id}`);
  selected = { kind: 'stack', id: live.id };
  drawStackSelection(engine);
  renderBar(engine);
  return { ok: true, id: live.id, stack: live };
}

function stackPop(engine) {
  if (selected?.kind !== 'stack' || placing) return null;
  const row = stackRow(engine, selected.id);
  if (!row) return null;
  if (stackCount?.id === row.id && stackCount.count === row.count) {
    return { key: `sc:${row.id}:${row.count}`, title: itemName(row), actions: [], extra: [stackCount.chooser.panel] };
  }
  closeStackCount(engine);
  const rot = cleanStackRotation(row.rot);
  const flip = row.flip === true;
  const band = cleanStackBand(row.band);
  const full = packPickupFull(engine, { cls: row.classTsid, count: row.count, contents: row.contents });
  // R64: off with Glitch's line when the pack can't take any of it (the pick up itself refuses too).
  const pickup = { label: 'Pick up', disabled: Boolean(full), title: full, attrs: { 'data-home-stack': 'pickup' }, onClick: () => askStackCount(engine, row) };
  return {
    key: `s:${row.id}:${row.count}:${row.x}:${row.y}:${rot}:${flip ? 1 : 0}:${band}:${full ? 'full' : ''}:${behindHint() ? 1 : 0}`,
    title: itemName(row),
    sub: [BUILDER_TEXT.stackHint, behindHint()].filter(Boolean).join(' '),
    actions: [
      { label: 'Move', attrs: { 'data-home-stack': 'move' }, onClick: () => { stackCarry = { id: row.id }; syncFloating(engine, true); } },
      { label: `Lean: ${stackRotationLabel(rot)}`, title: 'Cycle how this item leans or lies flat', attrs: { 'data-home-stack': 'rotate', 'data-stack-rot': String(rot) }, onClick: () => runStackAction(engine, 'rotate') },
      { label: 'Flip', pressed: flip, title: 'Mirror this item horizontally', attrs: { 'data-home-stack': 'flip', 'data-stack-flip': flip ? 'on' : 'off' }, onClick: () => runStackAction(engine, 'flip') },
      ...(canStackDepth(row) ? [{
        label: band === 'bookshelf' ? 'Depth: Back' : 'Depth: Walk',
        pressed: band === 'bookshelf',
        title: 'Move this item to the back wall line or the walk line',
        attrs: { 'data-home-stack': 'depth', 'data-stack-band': band || 'walk' },
        onClick: () => runStackAction(engine, 'depth'),
      }] : []),
      pickup,
    ],
    extra: row.shared ? [] : arrangePopParts(engine, { vertical: false }),
  };
}

/** A stack dragged (or carried after Move): the marker shows where it will rest, or the pack lights up. */
function moveStackDrag(engine, e) {
  lastClient = { x: e.clientX, y: e.clientY };
  const row = stackRow(engine, drag.id);
  const toPack = overPack(e.clientX, e.clientY);
  drag.over = toPack ? 'tray' : overCanvas(e) ? 'room' : null;
  const tray = ui?.builder?.tray;
  if (tray && tray.classList.contains('is-drop-target') !== toPack) {
    tray.classList.toggle('is-drop-target', toPack);
    const note = tray.querySelector('.hb-tray-note');
    if (note) {
      if (toPack) note.dataset.was = note.textContent;
      note.textContent = toPack ? BUILDER_TEXT.dropInPack : note.dataset.was || '';
    }
  }
  document.getElementById('pack-bar')?.classList.toggle('is-drop-target', toPack);
  const rawP = worldPoint(engine, e);
  const hit = drag.over === 'room' && row ? displayDropAt(engine, toRoom(rawP), row.classTsid) : null;
  drawDisplayTarget(engine, hit);
  const p = toRoom(grabbedPoint(rawP, drag ? { dx: drag.grabDx, dy: drag.grabDy } : null));
  const target = drag.over === 'room' && row && !hit ? stackSpotAt(p, { classTsid: row.classTsid, band: cleanStackBand(row.band) }) : null;
  // Over a like stack it joins (#593): the marker sits on that stack.
  const join = moveJoins(engine, row, target);
  drawPackMarker(engine, join ? { x: join.x - roomX0(), y: join.y } : target, row);
  syncFloating(engine);
  engine.setData('homeDrag', `stack:${row?.classTsid || ''}:${drag.over || ''}`);
}

function endStackDrag(engine, e, cancelled) {
  const was = drag;
  drag = null;
  lastClient = null;
  edgeSince = 0;
  drawPackMarker(engine, null);
  clearDisplayTarget(engine);
  ui?.builder?.tray?.classList.remove('is-drop-target');
  document.getElementById('pack-bar')?.classList.remove('is-drop-target');
  engine.setData('homeDrag', '');
  if (cancelled || !was) return null;
  if (overPack(e.clientX, e.clientY)) return pickUpStack(engine, was.id);
  if (!overCanvas(e)) return null;
  const rawP = worldPoint(engine, e);
  const row = stackRow(engine, was.id);
  const hit = row ? displayDropAt(engine, toRoom(rawP), row.classTsid) : null;
  if (hit) return stackIntoBox(engine, was.id, hit);
  const p = toRoom(grabbedPoint(rawP, was ? { dx: was.grabDx, dy: was.grabDy } : null));
  const res = moveStack(engine, was.id, p);
  if (res?.ok && selected?.kind === 'stack' && selected.id === was.id) gripped = { kind: 'stack', id: was.id };
  return res;
}

// --- the floating actions and the Place button

/** The selected piece's top centre and bottom on screen. */
function popAnchor(engine) {
  if (selected?.kind === 'stack') {
    const row = stackRow(engine, selected.id);
    if (!row) return null;
    const b = stackBox(row);
    const top = clientPoint(engine, b.x + b.w / 2, b.y);
    const bottom = clientPoint(engine, b.x + b.w / 2, b.y + b.h);
    return top && bottom ? { x: top.x, y: top.y, bottom: bottom.y } : null;
  }
  if (selected?.kind === 'thing' || selected?.kind === 'builtin') {
    const b = selected.kind === 'builtin' ? builtinBox(selected.id) : findThing(engine, selected.id)?.box();
    if (!b) return null;
    const top = clientPoint(engine, b.x + b.w / 2, b.y);
    const bottom = clientPoint(engine, b.x + b.w / 2, b.y + b.h);
    return top && bottom ? { x: top.x, y: top.y, bottom: bottom.y } : null;
  }
  if (selected?.kind === 'furniture') {
    const item = placedItem(decor, selected.id);
    if (!item) return null;
    const b = furnitureBounds(item);
    const top = clientPoint(engine, b.x + b.w / 2 + roomX0(), b.y);
    const bottom = clientPoint(engine, b.x + b.w / 2 + roomX0(), b.y + b.h);
    return top && bottom ? { x: top.x, y: top.y, bottom: bottom.y } : null;
  }
  if (selected?.kind === 'fixture') {
    const s = fixtureTarget(engine, selected.id)?.sprite;
    if (!s) return null;
    const top = clientPoint(engine, s.x, s.y - MOVABLE_FIXTURES[selected.id].tall);
    const bottom = clientPoint(engine, s.x, s.y + 24);
    return top && bottom ? { x: top.x, y: top.y, bottom: bottom.y } : null;
  }
  if (selected?.kind === 'cultivation') {
    const st = activeCult();
    const item = st.items.find((row) => row.id === selected.id);
    if (!item) return null;
    const x = cultivationWorldX(item, st);
    const top = clientPoint(engine, x, itemGroundY(st, item) - 150);
    const bottom = clientPoint(engine, x, itemGroundY(st, item) + 24);
    return top && bottom ? { x: top.x, y: top.y, bottom: bottom.y } : null;
  }
  return null;
}

/** Under the ghost's foot (the bottom of its drawn bounds). */
function ghostAnchor(engine, g) {
  const f = canvasFrame(engine);
  const b = g.getBounds?.();
  if (!f || !b) return null;
  const bx = b.x ?? b.minX;
  const by = b.y ?? b.minY;
  return { x: f.rect.left + (bx + b.width / 2) / f.k, y: f.rect.top + (by + b.height) / f.k };
}

/**
 * The floating actions by the selected piece and the Place button under the ghost. `force`
 * rebuilds the actions (after a change); each frame only moves them with the camera.
 */
let bannerZoneAt = 0;
let bannerZoneKey = '';
/** The banner as a notify zone (engine.reserveZone, js/notify-view.js): notices show under it. */
function reserveBannerZone(engine, force = false) {
  const now = Date.now();
  if (!force && now - bannerZoneAt < 500) return;
  bannerZoneAt = now;
  const banner = mode && ui?.builder && !ui.builder.bar.hidden ? ui.builder.banner : null;
  const b = banner?.getBoundingClientRect?.();
  // The banner's note hangs under it (report #182): notices keep clear of both.
  const n = b?.height ? banner.querySelector?.('.hb-banner-note')?.getBoundingClientRect?.() : null;
  const r = b?.height ? { left: Math.min(b.left, n?.height ? n.left : b.left), top: b.top, right: Math.max(b.right, n?.height ? n.right : b.right), bottom: Math.max(b.bottom, n?.height ? n.bottom : b.bottom), height: b.height } : null;
  const host = ui?.root?.getBoundingClientRect?.();
  // I581: on a phone the built-in things' list fills the middle: notices go under it.
  const list = builtinsOpen && r?.height && host && !ui.builder.pop?.hidden ? ui.builder.pop.getBoundingClientRect() : null;
  if (list && list.top < host.top + host.height / 2 && list.left < host.left + host.width / 2) r.bottom = Math.max(r.bottom, list.bottom);
  const rect = r?.height && host ? { left: r.left - host.left, top: r.top - host.top, right: r.right - host.left, bottom: r.bottom - host.top } : null;
  const key = rect ? `${Math.round(rect.left)},${Math.round(rect.top)},${Math.round(rect.right)},${Math.round(rect.bottom)}` : '';
  if (key === bannerZoneKey) return;
  bannerZoneKey = key;
  engine.reserveZone?.('home-builder-banner', rect);
}

function syncFloating(engine, force = false) {
  const b = ui?.builder;
  if (!b) return;
  reserveBannerZone(engine, force);
  if (!mode || !scene) {
    popModel = null;
    closeStackCount(engine);
    b.setPop(null);
    b.setPlace(null);
    return;
  }
  if (selected?.kind !== 'stack' || selected.id !== stackCount?.id) closeStackCount(engine);
  if (layoutsOpen && (mode !== 'decorate' || selected || placing)) layoutsOpen = false;
  if (builtinsOpen && (mode !== 'decorate' || selected || placing || !inBogApartment())) {
    builtinsOpen = false;
    renderBar(engine);
    return;
  }
  if (force) popModel = builtinsOpen ? builtinsPop(engine) : layoutsOpen ? layoutsPop(engine) : mode === 'decorate' ? (selected?.kind === 'stack' ? stackPop(engine) : selected?.kind === 'thing' ? thingPop(engine) : selected?.kind === 'builtin' ? builtinPop(engine) : furniturePop(engine)) : selected?.kind === 'fixture' ? fixturePop(engine) : cultivationPop(engine);
  // Ticket 52: the style column stands in for the piece's actions while it is open.
  if (popModel && !drag && !groupDrag && !thingGroupDrag && !placing && !stackCarry && !upgradePickerOpen()) b.setPop(popModel, layoutsOpen || builtinsOpen ? layoutsAnchor() : popAnchor(engine));
  else b.setPop(null);
  // ARRANGE: the readout's words follow the piece (the actions are not rebuilt for a nudge).
  syncReadout();
  const g = scene.ghost;
  // A cultivation dragged from the tray is bought where it is let go: no Place button over it, where it
  // hid the ghost's ground marker (the yard's ground stands just over the tray at 1352x802).
  if (!placing || !g || g.destroyed || (packDrag && !packDrag.furniture) || drag?.over === 'tray' || (drag?.source === 'tray' && placing.kind === 'cultivation')) {
    b.setPlace(null);
    return;
  }
  let label = placing.moveId ? BUILDER_TEXT.moveHere : BUILDER_TEXT.place;
  if (placing.kind === 'cultivation' && !placing.moveId) {
    if (placing.cost == null) placing.cost = cultivationChoices(activeCult(), engine.pc).find((row) => row.protoClass === placing.protoClass)?.cost ?? 0;
    label = placeCostText(placing.cost);
  }
  b.setPlace({
    label,
    disabled: g.ok === false,
    badTitle: "It doesn't fit here. Move it somewhere else.",
    onRefused: () => engine.playSound?.('CLICK_FAILURE', { volume: 0.4 }),
    follow: Boolean(drag || packDrag) || (carryBy === 'pointer' && pointer.inside),
    onClick: () => {
      if (!placing) return;
      const at = carryAt(engine);
      const res = placeAtPointer(engine, placing.kind === 'furniture' ? toRoom(at) : at);
      engine.setData('homeDropLast', res?.ok ? 'placed' : `refused:${res?.reason || ''}`);
    },
  }, ghostAnchor(engine, g));
}

/** A double click selects once: only a later click goes to the piece behind. */
const DOUBLE_CLICK_MS = 350;

function bindPointer(engine) {
  if (typeof document === 'undefined' || bindPointer.bound) return;
  const root = document.getElementById('game-root');
  if (!root) return;
  bindPointer.bound = true;
  const isCanvas = (e) => e.target?.tagName === 'CANVAS';
  let press = null; // a placed piece pressed, before it is a drag
  root.addEventListener('pointermove', (e) => {
    if (!mode && scene && e.pointerType === 'mouse' && isCanvas(e) && !press) {
      // HandOfDecorator updateHighlightedLISView: a piece you could lift glows under the cursor.
      const loose = looseRoom(engine);
      const at = loose ? worldPoint(engine, e) : null;
      const thing = loose ? thingAt(engine, at) : null;
      const under = loose && !thing && !decor?.quietDecor ? looseItemAt(engine, at) : null;
      const item = movesLoose(under) ? under : null;
      setHover(engine, item?.id ?? null);
      if (e.target.style) e.target.style.cursor = item || thing ? 'grab' : '';
      if (item && !looseHintShown) {
        looseHintShown = true;
        engine.toast(LOOSE_HINT, 4200);
      }
      return;
    }
    if (mode) freeHand = Boolean(e.altKey);
    if (!mode || !scene || !isCanvas(e) || drag || press?.dragging || press?.kind === 'pan') return;
    const p = worldPoint(engine, e);
    pointer = { ...p, inside: true };
    if (placing && carryBy !== 'pointer' && e.pointerType === 'mouse' && (e.movementX || e.movementY)) carryBy = 'pointer';
    if (stamping) {
      // A finger has no hover: its taps light the target (tapStamp); a pen that hovers previews as the mouse does.
      if (e.pointerType === 'touch') return;
      const hit = stampTargetAt(toRoom(p));
      if (JSON.stringify(hit) !== JSON.stringify(stampHover)) {
        stampHover = hit;
        drawStampMarks(engine);
        redrawPreview(engine);
      }
      return;
    }
    if (placing) {
      updateGhost(engine);
      return;
    }
    if (stackCarry && mode === 'decorate') {
      const row = stackRow(engine, stackCarry.id);
      const r = toRoom(p);
      drawPackMarker(engine, row ? stackSpotAt(r, { classTsid: row.classTsid }) : null, row);
      return;
    }
    if (mode === 'decorate') {
      const front = decorPickAt(engine, p).pick;
      const over = front?.kind === 'furniture' ? placedItem(decor, front.id) : null;
      setHover(engine, over?.id ?? null);
      if (inBogApartment()) hoverBuiltin(engine, front || wiring ? null : p);
    }
  }, true);
  root.addEventListener('pointerleave', () => {
    if (mode === 'decorate' || !mode) setHover(engine, null);
  }, true);
  root.addEventListener('wheel', (e) => {
    if (!isCanvas(e) || !panDecorCamera(engine, e.deltaX, e.deltaY, e.shiftKey)) return;
    e.preventDefault();
    e.stopPropagation();
  }, { capture: true, passive: false });
  const onPressMove = (e) => {
    if (!press || e.pointerId !== press.pointerId) return;
    if (press.kind === 'thinggroup') {
      // #1538: the picked things follow the pointer, each resting where it is let go.
      if (!press.dragging && Math.hypot(e.clientX - press.x, e.clientY - press.y) < DRAG_DIST) return;
      e.preventDefault();
      if (!press.dragging) {
        press.dragging = true;
        const base = press.keys.map((k) => findThing(engine, k)).filter(Boolean).map(thingSpec);
        thingGroupDrag = { keys: press.keys, from: press.from, start: captureArrange(engine, 'furniture'), base, moves: [] };
        syncFloating(engine, true);
      }
      moveThingGroupDrag(engine, worldPoint(engine, e));
      return;
    }
    if (press.kind === 'box' || press.kind === 'group') {
      // Nudgery III: a box being dragged on the floor, or the picked group following the pointer.
      if (!press.dragging && Math.hypot(e.clientX - press.x, e.clientY - press.y) < DRAG_DIST) return;
      e.preventDefault();
      const at = toRoom(worldPoint(engine, e));
      if (!press.dragging) {
        press.dragging = true;
        if (press.kind === 'group') {
          groupDrag = { ids: press.ids, from: press.from, start: captureArrange(engine, 'furniture'), base: snapshotRows(decor.placed, FURNITURE_FIELDS), upDown: groupMovesUpDown(decor, press.ids, { doorClass: DOOR_CLASS }), dx: 0, dy: 0 };
          syncFloating(engine, true);
        }
      }
      if (press.kind === 'box') {
        pickBox = { from: press.from, to: at };
        drawPickBox(engine);
      } else moveGroupDrag(engine, at);
      return;
    }
    if (press.kind === 'pan') {
      // Report #277: a finger on the room's bare wall or floor moves the decorate camera.
      if (!press.panning && Math.hypot(e.clientX - press.x, e.clientY - press.y) < (press.slop ?? DRAG_DIST)) return;
      press.panning = true;
      e.preventDefault();
      dragDecorCamera(engine, press, e);
      return;
    }
    if (!press.dragging) {
      const moved = Math.hypot(e.clientX - press.x, e.clientY - press.y);
      if (press.loose && press.touch && !press.held) {
        // A finger that moves before it has held is a slide, not a lift.
        if (moved > LONG_PRESS_SLOP) endLoosePress();
        return;
      }
      if (moved < DRAG_DIST) return;
      // The press opened this piece's own menu (a cabinet, a Door): the drag takes over.
      if (press.loose) {
        if (mode || placing || upgradePickerOpen() || engine.questDialogueOpen?.()) return endLoosePress();
        clearTimeout(press.timer);
        clearTimeout(press.menuTimer);
        if (press.kind === 'thing') {
          const t = findThing(engine, press.id);
          if (t?.target && engine.interactionTarget?.() === t.target) engine.closeVerbMenu?.();
        } else if (targetIsPiece(engine.interactionTarget?.(), { id: press.id })) engine.closeVerbMenu?.();
      }
      // HandOfDecorator locDragStart: a placed piece pressed and moved is carried.
      press.dragging = true;
      if (press.kind === 'thing') {
        if (!findThing(engine, press.id)) {
          press = null;
          return;
        }
        drag = { source: 'thing', id: press.id, over: 'room', ...(press.loose ? { loose: true } : {}) };
        setHover(engine, null);
        syncFloating(engine, true);
        moveThingDrag(engine, e);
        return;
      }
      if (press.kind === 'builtin') {
        const b = builtinBox(press.id);
        const from = worldPoint(engine, { clientX: press.x, clientY: press.y });
        if (!b) {
          press = null;
          return;
        }
        drag = { source: 'builtin', id: press.id, over: 'room', dx: b.x + b.w / 2 - from.x, dy: b.y + b.h / 2 - from.y };
        drawBuiltinSelection(engine);
        syncFloating(engine, true);
        moveBuiltinDrag(engine, e);
        return;
      }
      if (press.kind === 'stack') {
        // I468: grab a floor-depth bag by where it was pressed, so dragging horizontally stays on its chosen band.
        const row = stackRow(engine, press.id);
        const grab = row && isFloorDepthBag(row.classTsid) ? worldPoint(engine, { clientX: press.x, clientY: press.y }) : null;
        const grabOff = grab ? { dx: row.x - grab.x, dy: row.y - grab.y } : null;
        drag = { source: 'stack', id: press.id, over: 'room', ...(grabOff ? { grabDx: grabOff.dx, grabDy: grabOff.dy } : {}) };
        setHover(engine, null);
        syncFloating(engine, true);
        moveStackDrag(engine, e);
        return;
      }
      if (press.kind === 'fixture') beginFixtureMove(engine, press.id);
      else if (press.kind === 'cultivation') beginNudge(engine, press.id);
      else beginMove(engine, press.id, worldPoint(engine, { clientX: press.x, clientY: press.y }));
      if (!placing) {
        press = null;
        return;
      }
      drag = { source: 'room', id: press.id, over: 'room', ...(press.loose ? { loose: true } : {}) };
      carryBy = 'pointer';
      setHover(engine, null);
    }
    if (drag?.source === 'stack') moveStackDrag(engine, e);
    else if (drag?.source === 'thing') moveThingDrag(engine, e);
    else if (drag?.source === 'builtin') moveBuiltinDrag(engine, e);
    else moveDrag(engine, e);
  };
  const endLoosePress = () => {
    if (press) {
      clearTimeout(press.timer);
      clearTimeout(press.menuTimer);
    }
    press = null;
  };
  const onPressUp = (e) => {
    if (!press || e.pointerId !== press.pointerId) return;
    clearTimeout(press.timer);
    clearTimeout(press.menuTimer);
    window.removeEventListener('pointermove', onPressMove, true);
    window.removeEventListener('pointerup', onPressUp, true);
    window.removeEventListener('pointercancel', onPressUp, true);
    const was = press;
    press = null;
    if (was.kind === 'box') {
      // A still click on bare floor only deselects (done on the press).
      if (was.dragging) endPickBox(engine);
      else publish(engine);
      return;
    }
    if (was.kind === 'thinggroup') {
      if (was.dragging) endThingGroupDrag(engine, e.type === 'pointercancel');
      else {
        syncFloating(engine, true);
        publish(engine);
      }
      return;
    }
    if (was.kind === 'group') {
      if (was.dragging) endGroupDrag(engine, e.type === 'pointercancel');
      else {
        syncFloating(engine, true);
        publish(engine);
      }
      return;
    }
    if (was.kind === 'pan' && was.stamp) {
      // #869: a still tap with a swatch picked previews, then applies (tapStamp); a drag only panned.
      if (!was.panning && e.type !== 'pointercancel' && stamping) tapStamp(engine, was.stamp);
      return;
    }
    if (was.through && !was.dragging && e.type !== 'pointercancel' && clickThrough(engine, was.through)) return;
    if (!was.dragging || !drag) {
      // #1356: a plain left-click (without drag) on a placed light outside Decorate opens its dimmer.
      if (was.loose && !was.dragging && e.type !== 'pointercancel' && !was.kind && !was.hasInteractable && looseRoom(engine)) {
        const item = placedItem(decor, was.id);
        if (item && ownLightOf(item) && mayTendLightsHere(engine)) {
          openLightPicker(engine, item.id, { at: { x: e.clientX, y: e.clientY } });
        }
      }
      return;
    }
    if (drag.source === 'stack') {
      endStackDrag(engine, e, e.type === 'pointercancel');
      return;
    }
    if (drag.source === 'thing') {
      endThingDrag(engine, e, e.type === 'pointercancel');
      publish(engine);
      return;
    }
    if (drag.source === 'builtin') {
      endBuiltinDrag(engine, e, e.type === 'pointercancel');
      publish(engine);
      return;
    }
    endDrag(engine, e, { cancelled: e.type === 'pointercancel', overTray: Boolean(ui?.builder?.trayHit(e.clientX, e.clientY)) });
  };
  // RIGHTCLICK (Austin 2026-11-03, audit item 6): in Decorate and Cultivate a right-click on the room
  // selects the piece and shows its actions (the press below takes any button; only the main one
  // drags), so the browser's menu never opens over them (the world's menu neither: game.js
  // worldRightClick stands down while an edit mode is on). QA: canvas data contextMenu home:<kind>.
  // G369: outside Decorate, the echo of a long press that already opened the menu, a lift in progress, or a piece's style.
  root.addEventListener('contextmenu', (e) => {
    if (mode || !scene || !isCanvas(e)) return;
    if (Date.now() < pieceMenuEcho || drag?.loose || loosePieceContext(engine, e)) {
      e.preventDefault();
      e.stopPropagation();
    }
  }, true);
  root.addEventListener('contextmenu', (e) => {
    if (!mode || !scene || !isCanvas(e)) return;
    e.preventDefault();
    engine.setData('contextMenu', selected ? `home:${selected.kind}:${selected.id}` : '');
  });
  root.addEventListener('pointerdown', (e) => {
    if (!mode && scene && isCanvas(e) && e.button === 0 && !(e.pointerType === 'mouse' && e.ctrlKey) && looseRoom(engine)) {
      // G369: nothing stops here, so the click still goes on to game.js as ever.
      const p = worldPoint(engine, e);
      // #1074: an Icon or a Garden Gnome you set down lifts as a piece does (its menu still opens on the press).
      const thing = thingAt(engine, p);
      if (thing) {
        pointer = { ...p, inside: true };
        press = { kind: 'thing', id: thingKey(thing), x: e.clientX, y: e.clientY, pointerId: e.pointerId, dragging: false, loose: true, touch: e.pointerType !== 'mouse' };
        if (press.touch) {
          const mine = press;
          mine.timer = setTimeout(() => { mine.held = true; }, LOOSE_HOLD_MS);
        }
        window.addEventListener('pointermove', onPressMove, true);
        window.addEventListener('pointerup', onPressUp, true);
        window.addEventListener('pointercancel', onPressUp, true);
        return;
      }
      const item = looseItemAt(engine, p);
      if (!movesLoose(item)) return;
      pointer = { ...p, inside: true };
      const hasInteractable = Boolean(engine.interactableAt?.(p.x, p.y));
      press = { id: item.id, x: e.clientX, y: e.clientY, pointerId: e.pointerId, dragging: false, loose: true, hasInteractable, touch: e.pointerType !== 'mouse' };
      if (press.touch) {
        const mine = press;
        mine.timer = setTimeout(() => { mine.held = true; }, LOOSE_HOLD_MS);
        // A long press with no menu of its own opens the style (iOS Safari sends no contextmenu).
        mine.menuTimer = setTimeout(() => {
          if (press !== mine || mine.dragging || engine.interactableAt?.(p.x, p.y) || Date.now() < pieceMenuEcho) return;
          if (openPieceMenu(engine, item, { x: mine.x, y: mine.y })) endLoosePress();
        }, LONG_PRESS_MS);
      }
      window.addEventListener('pointermove', onPressMove, true);
      window.addEventListener('pointerup', onPressUp, true);
      window.addEventListener('pointercancel', onPressUp, true);
      return;
    }
    if (!mode || !scene || !isCanvas(e)) return;
    e.stopPropagation();
    e.preventDefault();
    // Only the main button sets a carried thing down: the client placed with the carry UI's button
    // or Enter (CultCarryUI.as 38, 49-50; CultManager.as 1073-1085) and had no right-click there,
    // so a right-click on the way no longer buys a garden (Live Help 2026-11-12).
    if ((placing || stamping) && e.pointerType === 'mouse' && (e.button !== 0 || e.ctrlKey)) return;
    const p = worldPoint(engine, e);
    pointer = { ...p, inside: true };
    if (placing) {
      // Furniture takes room x; cultivations take world x.
      carryBy = 'pointer';
      updateGhost(engine);
      const res = placeAtPointer(engine, placing.kind === 'furniture' ? toRoom(grabbed(p)) : p);
      engine.setData('homeDropLast', res?.ok ? 'placed' : `refused:${res?.reason || ''}`);
      return;
    }
    if (stamping) {
      if (e.pointerType === 'mouse') stampAt(engine, toRoom(p));
      else if (!press && scene.room === 'interior') {
        // #869 (Austin 2026-12-01): the swatch stays picked (#813), so a finger still pans the room
        // (#277): the press is a pan, and only a lift that never moved past LONG_PRESS_SLOP taps
        // the stamp (onPressUp). A drag that starts on the previewed spot pans and paints nothing.
        press = { kind: 'pan', x: e.clientX, y: e.clientY, pointerId: e.pointerId, dragging: false, from: { x: decorCamX, y: decorPan }, stamp: toRoom(p), slop: LONG_PRESS_SLOP };
        window.addEventListener('pointermove', onPressMove, true);
        window.addEventListener('pointerup', onPressUp, true);
        window.addEventListener('pointercancel', onPressUp, true);
      } else tapStamp(engine, toRoom(p));
      return;
    }
    if (mode === 'decorate' && stackCarry) {
      const id = stackCarry.id;
      stackCarry = null;
      drawPackMarker(engine, null);
      moveStack(engine, id, toRoom(p));
      publish(engine);
      return;
    }
    // #1777: the piece whose picture is pressed, front first (decorPickAt); pressed again, the one behind it.
    const now = Date.now();
    const found = mode === 'decorate' ? decorPickAt(engine, p, { touch: e.pointerType !== 'mouse' }) : { hits: [], pick: null };
    const pick = found.pick;
    const plain = e.button === 0 && !e.shiftKey && !(e.pointerType === 'mouse' && e.ctrlKey);
    const through = plain && !wiring && now - lastHits.at > DOUBLE_CLICK_MS && sameHit(pick)(selected) && found.hits.length > 1 ? { through: found.hits } : {};
    lastHits = { hits: found.hits, at: now };
    if (!sameHit(gripped)(pick)) gripped = null;
    // #1074: a thing you set down (an Icon, a Garden Gnome) is in front of the piece it rests on.
    const thing = pick?.kind === 'thing' ? findThing(engine, pick.id) : null;
    if (thing) {
      // #1538: a thing is selected as a piece is (its actions, the arrows); with Nudgery III,
      // Shift-click picks several, and a press on a picked one moves them all once it is dragged.
      const key = thingKey(thing);
      const stewardOn = steward(engine) && e.button === 0 && !(e.pointerType === 'mouse' && e.ctrlKey);
      setHover(engine, null);
      if (stewardOn && e.shiftKey) {
        toggleThingPicked(engine, key);
        return;
      }
      const group = stewardOn ? pickedThingsNow(engine) : [];
      if (!group.includes(key)) clearPicked();
      selected = { kind: 'thing', id: key };
      drawStackSelection(engine);
      renderFurniture(engine);
      renderBar(engine);
      if (e.button === 0) {
        press = group.includes(key)
          ? { kind: 'thinggroup', id: key, keys: group, from: p, x: e.clientX, y: e.clientY, pointerId: e.pointerId, dragging: false }
          : { kind: 'thing', id: key, ...through, x: e.clientX, y: e.clientY, pointerId: e.pointerId, dragging: false };
        window.addEventListener('pointermove', onPressMove, true);
        window.addEventListener('pointerup', onPressUp, true);
        window.addEventListener('pointercancel', onPressUp, true);
      }
      syncFloating(engine, true);
      publish(engine);
      return;
    }
    const stack = pick?.kind === 'stack' ? stackRow(engine, pick.id) : null;
    if (stack) {
      // A stack on a shelf is in front of the shelf: it takes the press first.
      setHover(engine, null);
      selectStack(engine, stack.id);
      if (e.button === 0) {
        press = { kind: 'stack', id: stack.id, ...through, x: e.clientX, y: e.clientY, pointerId: e.pointerId, dragging: false };
        window.addEventListener('pointermove', onPressMove, true);
        window.addEventListener('pointerup', onPressUp, true);
        window.addEventListener('pointercancel', onPressUp, true);
      }
    } else if (mode === 'decorate') {
      const item = wiring ? furnitureAt(toRoom(p)) : pick ? placedItem(decor, pick.id) : null;
      // #1539: wiring a Light Switch: a click on a lamp wires or unwires it; on the switch or the bare room, it finishes.
      if (wiring && e.button === 0) {
        setHover(engine, null);
        wireClick(engine, item);
        publish(engine);
        return;
      }
      const stewardOn = steward(engine) && e.button === 0 && !(e.pointerType === 'mouse' && e.ctrlKey);
      // Nudgery III: Shift-click picks several pieces (adds one, or takes it away again).
      if (stewardOn && e.shiftKey && item && pickable(item, { doorClass: DOOR_CLASS })) {
        setHover(engine, null);
        togglePicked(engine, item);
        return;
      }
      // Nudgery III: a press on a picked piece moves the whole group once it is dragged.
      const group = stewardOn && item ? pickedNow() : [];
      if (group.includes(item?.id)) {
        selected = { kind: 'furniture', id: item.id };
        setHover(engine, null);
        renderFurniture(engine);
        press = { kind: 'group', id: item.id, ids: group, from: toRoom(p), x: e.clientX, y: e.clientY, pointerId: e.pointerId, dragging: false };
        window.addEventListener('pointermove', onPressMove, true);
        window.addEventListener('pointerup', onPressUp, true);
        window.addEventListener('pointercancel', onPressUp, true);
        publish(engine);
        return;
      }
      clearPicked();
      // #1715: a built-in thing of a Bog apartment, behind the furniture, takes the press before the bare room does.
      const builtin = item ? null : builtinAt(p);
      if (builtin) {
        selected = { kind: 'builtin', id: builtin.key };
        setHover(engine, null);
        drawStackSelection(engine);
        renderFurniture(engine);
        renderBar(engine);
        if (e.button === 0) {
          press = { kind: 'builtin', id: builtin.key, x: e.clientX, y: e.clientY, pointerId: e.pointerId, dragging: false };
          window.addEventListener('pointermove', onPressMove, true);
          window.addEventListener('pointerup', onPressUp, true);
          window.addEventListener('pointercancel', onPressUp, true);
        }
        syncFloating(engine, true);
        publish(engine);
        return;
      }
      // Nudgery III: a mouse pressed on empty floor drags a box that picks what it touches.
      if (stewardOn && !item && e.pointerType === 'mouse' && !press) {
        selected = null;
        drawStackSelection(engine);
        renderFurniture(engine);
        renderBar(engine);
        press = { kind: 'box', from: toRoom(p), x: e.clientX, y: e.clientY, pointerId: e.pointerId, dragging: false };
        window.addEventListener('pointermove', onPressMove, true);
        window.addEventListener('pointerup', onPressUp, true);
        window.addEventListener('pointercancel', onPressUp, true);
        publish(engine);
        return;
      }
      selected = item ? { kind: 'furniture', id: item.id } : null;
      drawStackSelection(engine);
      setHover(engine, null);
      renderFurniture(engine);
      renderBar(engine);
      if (item && e.button === 0) {
        press = { id: item.id, ...through, x: e.clientX, y: e.clientY, pointerId: e.pointerId, dragging: false };
        window.addEventListener('pointermove', onPressMove, true);
        window.addEventListener('pointerup', onPressUp, true);
        window.addEventListener('pointercancel', onPressUp, true);
      } else if (!item && !press && e.pointerType !== 'mouse' && scene.room === 'interior') {
        // Report #277: a phone has no arrow keys, wheel or mouse at the edge, so a finger dragged
        // across the bare room scrolls it (the room follows the finger); a still tap only deselects.
        press = { kind: 'pan', x: e.clientX, y: e.clientY, pointerId: e.pointerId, dragging: false, from: { x: decorCamX, y: decorPan } };
        window.addEventListener('pointermove', onPressMove, true);
        window.addEventListener('pointerup', onPressUp, true);
        window.addEventListener('pointercancel', onPressUp, true);
      }
    } else if (fixtureAt(engine, p) && selectFixture(engine, fixtureAt(engine, p))) {
      // HOMEMAIL / PORCH: press and drag the Mail Dispatcher, the Mailbox or the Magic Rock, or click it for its actions.
      if (e.button === 0) {
        press = { kind: 'fixture', id: selected.id, x: e.clientX, y: e.clientY, pointerId: e.pointerId, dragging: false };
        window.addEventListener('pointermove', onPressMove, true);
        window.addEventListener('pointerup', onPressUp, true);
        window.addEventListener('pointercancel', onPressUp, true);
      }
    } else {
      const st = activeCult();
      const item = cultivationAt(p.x);
      selected = item ? { kind: 'cultivation', id: item.id } : null;
      drawCultivationMarkers(engine);
      renderBar(engine);
      const canDragCult = item && e.button === 0 && (isBalcony(st) ? st.items.length >= 2 || engine.learnedSkills.includes('nudgery_1') : engine.learnedSkills.includes('nudgery_1'));
      if (canDragCult) {
        press = { kind: 'cultivation', id: item.id, x: e.clientX, y: e.clientY, pointerId: e.pointerId, dragging: false };
        window.addEventListener('pointermove', onPressMove, true);
        window.addEventListener('pointerup', onPressUp, true);
        window.addEventListener('pointercancel', onPressUp, true);
      }
    }
    publish(engine);
  }, true);
  const typing = (t) => t?.matches?.('input, textarea, select, [contenteditable="true"]');
  window.addEventListener('keydown', (e) => {
    // #1278/#1279: the keys follow homeEditMode()'s rule (a scene and a mode). A ticket room entered while
    // decorating clears the scene but keeps the mode (an in-place rebuild needs it), and the arrows and
    // A/D were eaten as pans there while Space passed.
    if (!mode || !scene) {
      if (e.key === 'Escape' && drag?.loose) {
        e.stopImmediatePropagation();
        cancelCarry(engine);
        lastClient = null;
        engine.setData('homeDrag', '');
      } else if (upgradePickerOpen() && !typing(e.target)) {
        // FurnUpgradeDialog has the keys while it is up: Escape is its Cancel, and the avatar stands still.
        if (e.key === 'Escape') {
          e.stopImmediatePropagation();
          closeUpgradePicker(true);
          publish(engine);
        } else if (panKey(e.key) || e.key === ' ' || e.key === 'e' || e.key === 'E' || (e.key === 'Enter' && !e.target?.closest?.('button'))) {
          e.stopImmediatePropagation();
        }
      }
      return;
    }
    if (e.key === 'Escape') {
      if (typing(e.target) && e.target.tagName !== 'SELECT') return;
      // The Pack tab's pack: a stack's menu or an open bag takes Escape first (game.js closes it, as
      // on the street), then Escape leaves as before.
      if (mode === 'decorate' && typeof document !== 'undefined'
        && [document.getElementById('pack-popover'), document.getElementById('pack-bag')].some((n) => n && !n.hidden)) return;
      // G277: an open confirm takes Escape first, as its no (ConfirmationDialog.as closeFromUserInput
      // 102-111 submits escape_value; HouseExpandDialog.as 202-209 sets it false). The bar stays open.
      if (engine.questDialogueOpen?.()) return;
      e.stopImmediatePropagation();
      // How many's Esc is its Back, wherever the focus went.
      if (stackCount) {
        ui?.builder?.pop?.querySelector('[data-stack-count-back]')?.click();
        return;
      }
      // The style picker's Escape is its Cancel (FurnUpgradeDialog.as); it used to fall through
      // to deselecting the piece and left the picker open (ticket 52's QA).
      if (upgradePickerOpen()) {
        closeUpgradePicker(true);
        publish(engine);
        return;
      }
      // #1539: Escape finishes wiring a Light Switch (the switch stays picked).
      if (wiring) {
        endWiring(engine);
        publish(engine);
        return;
      }
      if (groupDrag) {
        endGroupDrag(engine, true);
      } else if (thingGroupDrag) {
        endThingGroupDrag(engine, true);
      } else if (drag?.source === 'stack') {
        endStackDrag(engine, e, true);
      } else if (drag || ui?.builder?.dragging) {
        ui?.builder?.cancelDrag();
        cancelCarry(engine);
      } else if (stackCarry) {
        stackCarry = null;
        drawPackMarker(engine, null);
        syncFloating(engine, true);
      } else if (stamping) {
        stopStamping(engine);
        redrawPreview(engine);
        renderBar(engine);
      } else if (placing) {
        cancelCarry(engine);
      } else if (selected) {
        selected = null;
        drawStackSelection(engine);
        if (mode === 'decorate') renderFurniture(engine);
        else drawCultivationMarkers(engine);
        renderBar(engine);
      } else if (builtinsOpen) {
        // I581: Escape closes the list and goes back to its button.
        toggleBuiltinsList(engine, true);
      } else {
        setMode(engine, null);
      }
      publish(engine);
      return;
    }
    // ARRANGE: Alt holds the grid and guides off (and a drop from swapping) while it is down.
    if (e.key === 'Alt') {
      if (!freeHand && placing) {
        freeHand = true;
        updateGhost(engine);
      }
      freeHand = true;
      e.preventDefault();
      return;
    }
    // ARRANGE: undo and redo (everyone), the grid's Shift+G and the arrows' nudges (Nudgery II).
    if (!typing(e.target) && !engine.questDialogueOpen?.() && arrangeKey(engine, e)) return;
    if (typing(e.target) || e.ctrlKey || e.metaKey || e.altKey || engine.questDialogueOpen?.()) return;
    // How many's buttons keep the keys (js/ui/count-chooser.js): the arrows step its count, not the camera.
    if (e.target?.closest?.('.count-pop')) return;
    const dir = panKey(e.key);
    if (mode === 'cultivate') {
      // CultManager: what you carry rides at your feet while you walk.
      if (dir && placing) {
        carryBy = 'avatar';
        pointer.inside = false;
      }
      return;
    }
    // Shift+D stays the decorate key (game.js): it leaves Decoration Mode.
    if (dir && !(e.shiftKey && (e.key === 'D' || e.key === 'd'))) {
      // The tray's tabs take Left and Right themselves.
      if (e.target?.closest?.('[role="tab"]') && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (placing?.kind === 'furniture' && carryBy === 'keys') moveKeyCarry(engine, dir, e.shiftKey);
      else {
        heldPan.add(e.key?.length === 1 ? e.key.toLowerCase() : e.key);
        heldFast = e.shiftKey;
      }
      return;
    }
    if (e.key === '[' || e.key === ']') {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (!placing && !stamping) selectAdjacent(engine, e.key === ']' ? 1 : -1);
      return;
    }
    if (e.key === 'Enter' && !e.target?.closest?.('button, a, [role="tab"]')) {
      if (placing && carryBy === 'keys') {
        e.preventDefault();
        ui?.builder?.place?.click();
      } else if (selected && !placing) {
        // Enter reaches the selected piece's actions.
        e.preventDefault();
        if (stackCount) stackCount.chooser.focus();
        else ui?.builder?.pop?.querySelector('button:not([disabled])')?.focus();
      }
    }
  }, true);
  window.addEventListener('keyup', (e) => {
    // Autofill fires keyup Events with no key (#1578).
    heldPan.delete(e.key?.length === 1 ? e.key.toLowerCase() : e.key);
    if (e.key === 'Shift') heldFast = false;
    if (e.key === 'Alt' && freeHand) {
      freeHand = false;
      if (mode) e.preventDefault();
      if (placing) updateGhost(engine);
    }
  }, true);
  window.addEventListener('blur', () => {
    heldPan.clear();
    freeHand = false;
  });
}

/**
 * Interior camera. The source room is 471 px from ceiling to floor front,
 * taller than the remake's 408 px location view, and the Tower floors use the
 * source y_cam_offset 220 (tower.js 487), which already frames the avatar
 * lower than a house (anchor 0.867 vs 0.75).
 *
 * Walking: the camera looks up as far as the camera rules allow (feet
 * MIN_GROUND_CLEARANCE above the pack), whatever the room's anchor, so the
 * whole wall shows. (A fixed -62 px was right for a house but put Tower feet
 * 8 px behind the pack; Decorate's fixed -105 px gave -3 / -51.)
 *
 * Decorate: the client's HandOfDecorator hides the avatars (start(): hidePCs),
 * holds them (stops_avatar_on_focus; game.js gameplayInputBlocked) and drives
 * the camera itself (CameraMan decorator_mode: camera_control_pt, bounded to
 * the location): the arrow keys and WASD scroll it across the whole room and
 * between the ceiling band and the floor (maybeScrollVPByKeys, Shift faster),
 * as do the mouse wheel (onMouseWheel, both axes) and a drag held at the
 * stage's edge (maybeScrollVPByDragging, after 500 ms). The camera starts
 * where the avatar stands, framing the floor's front edge just over the tray,
 * looks up to the ceiling band while a ceiling piece or ceiling swatch is in
 * hand or selected, and never leaves the house. Camera Mode's own look wins.
 */
const LOOK_VIEW_H = 408;
/** Ceiling band top (INTERIOR.ceilingTop) shows with this much room above it. */
const CEILING_MARGIN = 14;
let lastLook = { x: 0, y: 0 };
let decorPan = null; // key- or wheel-set look y while decorating (null = automatic)
let decorCamX = null; // the decorate camera's centre x (world), null = where the avatar stands
let hidAvatar = false;
let lastLookTag = '';
let insets = { top: 0, bottom: 0, at: 0 };

/**
 * The interior look offsets for an avatar at `playerY` with a camera anchor:
 * walk = the most look-up that keeps the feet `clearance` above the view
 * bottom; ceiling = the look that puts the ceiling band's top `margin` under
 * the view top. Both negative (up) or 0.
 */
export function interiorLook({ playerY = INTERIOR.floorY, anchor = 0.75, view = LOOK_VIEW_H, clearance = MIN_GROUND_CLEARANCE, ceilingTop = INTERIOR.ceilingTop, margin = CEILING_MARGIN } = {}) {
  // ceil: a whole-pixel look never takes the feet under the clearance (any view height).
  const walk = Math.min(0, Math.ceil(view * anchor - (view - clearance)));
  const ceiling = Math.min(walk, Math.round(ceilingTop - margin - playerY + view * anchor));
  return { walk, ceiling };
}

function roomAnchor(engine) {
  const offset = effectiveYCamOffset(engine?.street?.physics?.setting?.y_cam_offset, {
    homeInterior: scene?.background?.homeInterior === true,
    playerX: engine?.player?.x,
    houseX: scene?.background?.houseX,
  });
  return yCamOffsetAnchor(offset, engine?.camera?.h || LOOK_VIEW_H);
}

/** #1151: room above a walkable roof line (px) that the decorate camera scrolls up to show. */
const ROOF_DECOR_HEADROOM = 120;

/** #762 / #1151: on a house floor, how high the decorate camera scrolls: over a walkable roof when one stands above, else the attic's top. */
function decorAtticTop() {
  if (houseFloorHere() == null) return null;
  const room = scene?.background?.room;
  const roof = Number(room?.roofY);
  if (Number.isFinite(roof)) return roof - ROOF_DECOR_HEADROOM;
  const y = Number(room?.atticTop);
  return Number.isFinite(y) ? y : null;
}

/** A ceiling piece or the ceiling swatch is in hand or selected. */
function ceilingInHand() {
  if (stamping?.kind === 'ceiling') return true;
  if (placing?.kind === 'furniture' && FURNITURE_CATALOG[placing.classTsid]?.slot === 'ceiling') return true;
  if (selected?.kind === 'furniture') return decor?.placed?.find((row) => row.id === selected.id)?.slot === 'ceiling';
  return false;
}

function setAvatarHidden(engine, hide) {
  const p = engine?.player;
  if (!p) return;
  if (hide && !hidAvatar) {
    p.visible = false;
    hidAvatar = true;
  } else if (!hide && hidAvatar) {
    p.visible = true;
    hidAvatar = false;
  }
}

/** How much of the view the banner and the tray cover, in world px (measured four times a second). */
function decorInsets(engine, now = Date.now()) {
  if (now - insets.at < 250) return insets;
  const f = canvasFrame(engine);
  const r = ui?.builder?.roomRect?.();
  insets = f && r
    ? { top: Math.max(0, (r.top - f.rect.top) * f.k), bottom: Math.max(0, (f.rect.bottom - r.bottom) * f.k), at: now }
    : { top: 0, bottom: 0, at: now };
  return insets;
}

/** The held keys and a drag at the stage's edge move the decorate camera (dt in ms). */
function tickDecorPan(engine, range, dtMs) {
  const frames = Math.min(4, Math.max(0.25, (Number(dtMs) || 16.7) / 16.7));
  const speed = (heldFast ? PAN_SPEED.fast : PAN_SPEED.normal) * frames;
  let { dx, dy } = panDirection(heldPan);
  dx *= speed;
  dy *= speed;
  const dragging = Boolean(lastClient && (drag || packDrag || placeDrag));
  if (dragging) {
    // Outside the modes there may be no bar yet: the canvas is the area the room shows in.
    const edge = edgePan(lastClient.x, lastClient.y, ui?.builder?.roomRect?.() || canvasFrame(engine)?.rect);
    const now = Date.now();
    if (edge.dx || edge.dy) {
      if (!edgeSince) edgeSince = now;
      if (now - edgeSince > EDGE_DELAY_MS) {
        dx += edge.dx * PAN_SPEED.normal * frames;
        dy += edge.dy * PAN_SPEED.normal * frames;
      }
    } else edgeSince = 0;
  }
  if (!dx && !dy) return false;
  const span = panSpan();
  const before = { x: decorCamX, y: decorPan };
  decorCamX = clampRoomX((decorCamX ?? engine.player?.x ?? 0) + dx, { left: span.left, right: span.right, view: engine.camera?.w || 960 });
  if (dy) decorPan = Math.max(range.lo, Math.min(range.hi, Math.round((decorPan ?? (ceilingInHand() ? range.ceiling : range.floor)) + dy)));
  if (dragging && drag && (before.x !== decorCamX || before.y !== decorPan)) {
    // The room slid under a still pointer: what you carry stays under it.
    const f = canvasFrame(engine);
    if (f && drag.over === 'room') {
      pointer = { ...worldPoint(engine, { clientX: lastClient.x, clientY: lastClient.y }), inside: true };
      updateGhost(engine);
    }
  }
  // A pack stack's marker stays under the still pointer too (a shelf, the floor or the yard's ground there).
  const stackWhat = placeDrag || (packDrag && !packDrag.furniture && !packDrag.machine ? packDrag : null);
  if (dragging && stackWhat && !drag && (before.x !== decorCamX || before.y !== decorPan) && canvasFrame(engine)) {
    drawPackMarker(engine, packDropTarget(engine, { clientX: lastClient.x, clientY: lastClient.y }, stackWhat), stackWhat);
  }
  return true;
}

/** A Cultivate tray tile being dragged in the house or treehouse (over its yard). */
function yardTrayDrag() {
  return mode === 'cultivate' && (inHouse() || inTreehouse()) && drag?.source === 'tray' && placing?.kind === 'cultivation';
}

/** The back yard's ground, a little under it: what Decoration Mode keeps over its tray while the yard is in view. */
export const YARD_FLOOR_FRONT = BACK_YARD_GROUND_Y + 12;

/**
 * The lowest line Decoration Mode keeps over its tray: the house floor's front edge, or the back yard's ground
 * (60 px under the floor) while any of the yard is in view, so its stacks can be pressed (review 2026-11-27).
 */
function decorFloorFront(engine) {
  if (!inHouse() || !(roomX0() > 0)) return INTERIOR.floorFront;
  const w = engine?.camera?.w || 960;
  const left = (decorCamX ?? engine?.player?.x ?? 0) - w / 2;
  return left < roomX0() ? Math.max(INTERIOR.floorFront, YARD_FLOOR_FRONT) : INTERIOR.floorFront;
}

/**
 * Vertical camera range for Decoration Mode: in a hanging treehouse, extend `hi` down to the yard floor
 * (`treehouseYard().floorY + 24`) so players can pan vertically across the deck and yard alike (#1333).
 */
function decorVerticalRange(engine) {
  const playerY = engine.player?.y ?? INTERIOR.floorY;
  const ins = decorInsets(engine);
  const view = engine.camera?.h || LOOK_VIEW_H;
  const anchor = roomAnchor(engine);
  if (inBogApartment()) {
    const spec = bogStyleSpec(scene?.bogStyle || activeBogStyleNow());
    const minPodY = Math.min(...spec.pods.map((p) => p.y));
    const maxPodY = Math.max(...spec.pods.map((p) => p.y + p.h));
    // #1715: the camera rises over the room's top as far as the banner covers, or a phone's (three rows of
    // buttons) hid the upper pods' ceilings, and their doors and lanterns could not be taken hold of.
    if (scene.background) scene.background.cameraTopReach = Math.max(0, Math.ceil(ins.top + 10 - minPodY));
    return decorLook({ playerY, anchor, view, top: ins.top, bottom: ins.bottom, ceilingTop: minPodY, floorFront: maxPodY, atticTop: minPodY });
  }
  const range = decorLook({ playerY, anchor, view, top: ins.top, bottom: ins.bottom, ceilingTop: INTERIOR.ceilingTop, floorFront: decorFloorFront(engine), atticTop: decorAtticTop() });
  if (inTreehouse() && !treehouseYard().floorLevel) {
    const yardFront = Math.max(INTERIOR.floorFront, treehouseYard().floorY + 24);
    const yardRange = decorLook({ playerY, anchor, view, top: ins.top, bottom: ins.bottom, ceilingTop: INTERIOR.ceilingTop, floorFront: yardFront, atticTop: decorAtticTop() });
    const camX = decorCamX ?? engine?.player?.x ?? 0;
    const inYardView = playerY >= Math.round((INTERIOR.floorY + treehouseYard().floorY) / 2) || camX < TREEHOUSE.back.wallX;
    return {
      ceiling: range.ceiling,
      floor: inYardView ? yardRange.floor : range.floor,
      lo: Math.min(range.lo, yardRange.lo),
      hi: Math.max(range.hi, yardRange.hi),
    };
  }
  return range;
}

/**
 * What the view may scroll across: the house, and its back yard too (world x 0) in Decoration Mode, while a
 * Cultivate tile is dragged and while a pack stack is dragged in the house (review 2026-11-27: Decoration
 * Mode stopped at the house's wall, so the yard's stacks could not be reached, and a drag at the edge
 * landed just outside it). A carried piece of furniture still goes only in the house (snapPlacement).
 */
function panSpan() {
  const span = roomSpan();
  // #1189 / #1333: a piece that may stand outdoors, carried in a room with a yard, reaches the yard too (outside Decorate as well).
  const fire = placing?.kind === 'furniture' && goesOutdoors(placing.classTsid, placing.upgradeId) && Boolean(furnitureYard());
  const yard = inHouse() && roomX0() > 0 && (mode === 'decorate' || yardTrayDrag() || Boolean(placeDrag) || fire || upgradePickerOpen());
  if (yard) return { left: 0, right: span.right };
  // #1333: your treehouse's full yard (both hanging and Ground treehouses) is reachable when decorating, cultivating,
  // dragging a stack, carrying an outdoor piece, or styling a piece in the yard.
  const treeYard = inTreehouse() && (mode === 'decorate' || mode === 'cultivate' || yardTrayDrag() || Boolean(placeDrag) || fire || upgradePickerOpen());
  if (treeYard) return { left: treehouseCameraLeft(), right: span.right };
  return span;
}

function interiorCameraLook(engine, dtMs) {
  if (typeof engine?.setCameraLook !== 'function') return;
  const decorating = mode === 'decorate';
  setAvatarHidden(engine, decorating);
  const playerY = engine.player?.y ?? INTERIOR.floorY;
  const anchor = roomAnchor(engine);
  const view = engine.camera?.h || LOOK_VIEW_H;
  // CameraMan.as 121-138: while walking, y_cam_offset (+70 in house interiors, 220 in Towers) frames
  // the room directly with no extra vertical cameraLook offset. The back yard (left of the house)
  // keeps its camera as before (#681: an upright phone shows the yard from its top, the feet kept
  // over the pack): the walk look, which only ever raises the view.
  // #1790 (a phone's yard, in and out of Cultivate): not on a phone. Its camera already sets the feet over the
  // stick, Act, the pack row and Cultivate's tray (game.js streetCameraAnchor); raising the view from there put
  // the yard's ground, its Patches and the spot to place on back under them.
  const inYardHere = roomX0() > 0 && Number(engine.player?.x) < roomX0();
  let wantX = 0;
  let wantY = inYardHere && !isPhoneDevice() ? interiorLook({ playerY, anchor, view }).walk : 0;
  let kind = 'walk';
  if (!decorating) {
    if (inBogApartment() && scene?.background?.cameraTopReach) scene.background.cameraTopReach = 0;
    decorPan = null;
    heldPan.clear();
    // G369: a drag scrolls at the view's edge (HandOfDecorator onEnterFrame, maybeScrollVPByDragging) and
    // the style picker holds the camera on its piece (FurnUpgradeDialog.as 401-408); else it follows you.
    // A Cultivate tile dragged over the back yard scrolls the view at its edge, as Decorate's drag does,
    // so the whole yard is in reach of the drag.
    const yardDrag = yardTrayDrag();
    // Review 2026-11-27: a pack stack dragged in the house or its yard scrolls at the edge too.
    if (drag?.loose || yardDrag || placeDrag) tickDecorPan(engine, { lo: wantY, hi: wantY, floor: wantY, ceiling: wantY }, dtMs);
    else if (!upgradePickerOpen()) decorCamX = null;
    decorPan = null;
    if (decorCamX != null) {
      const span = panSpan();
      decorCamX = clampRoomX(decorCamX, { left: span.left, right: span.right, view: engine.camera?.w || 960 });
      wantX = Math.round(decorCamX - (engine.player?.x ?? 0));
      kind = 'carry';
    }
    // The room slid under a still pointer (a walk, the edge): what you carry stays under it.
    if ((drag?.loose || (yardDrag && drag.over === 'room')) && lastClient) {
      pointer = { ...worldPoint(engine, { clientX: lastClient.x, clientY: lastClient.y }), inside: true };
      updateGhost(engine);
    }
  } else {
    const range = decorVerticalRange(engine);
    tickDecorPan(engine, range, dtMs);
    // #1715: the room slides under a built-in thing held at the edge; it stays under the pointer.
    if (drag?.source === 'builtin' && lastClient) moveBuiltinDrag(engine);
    const auto = ceilingInHand() ? range.ceiling : range.floor;
    wantY = decorPan != null ? Math.max(range.lo, Math.min(range.hi, decorPan)) : auto;
    kind = decorPan != null ? 'pan' : wantY === range.floor ? 'walk' : 'ceiling';
    const span = panSpan();
    decorCamX = clampRoomX(decorCamX ?? engine.player?.x ?? span.left, { left: span.left, right: span.right, view: engine.camera?.w || 960 });
    wantX = Math.round(decorCamX - (engine.player?.x ?? 0));
  }
  const tag = `${kind}:${wantY}${hidAvatar ? ':hidden' : ''}`;
  if (tag !== lastLookTag) engine.setData('homeCameraLook', (lastLookTag = tag));
  engine.setData('homeCameraX', decorating ? String(decorCamX) : '');
  const now = engine.cameraLook || { x: 0, y: 0 };
  const ours = (now.x === 0 && now.y === 0) || (now.x === lastLook.x && now.y === lastLook.y);
  if (!ours || (now.x === wantX && now.y === wantY)) return;
  engine.setCameraLook(wantX, wantY);
  lastLook = { x: wantX, y: wantY };
}

/** HandOfDecorator onMouseWheel: pan the decorate camera both ways (Shift turns a vertical wheel sideways). */
function panDecorCamera(engine, deltaX, deltaY, sideways = false) {
  if (mode !== 'decorate' || scene?.room !== 'interior') return false;
  const dx = sideways && !deltaX ? deltaY : deltaX;
  const dy = sideways && !deltaX ? 0 : deltaY;
  if (dx) {
    const span = panSpan();
    decorCamX = clampRoomX((decorCamX ?? engine.player?.x ?? 0) + Math.sign(dx) * Math.min(80, Math.max(10, Math.abs(dx))), { left: span.left, right: span.right, view: engine.camera?.w || 960 });
  }
  if (dy) {
    const range = decorVerticalRange(engine);
    const from = decorPan ?? (ceilingInHand() ? range.ceiling : range.floor);
    decorPan = Math.max(range.lo, Math.min(range.hi, Math.round(from + Math.sign(dy) * Math.min(60, Math.max(10, Math.abs(dy))))));
  }
  return true;
}

/**
 * Report #277 (a player, iPhone): the touch way to HandOfDecorator's camera scroll. `press` holds
 * where the finger went down and the camera then ({ x: decorCamX, y: decorPan }); the camera moves
 * by the finger's whole travel in world px, the other way (the room follows the finger), within the
 * same bounds the keys keep.
 */
function dragDecorCamera(engine, press, e) {
  if (mode !== 'decorate' || scene?.room !== 'interior') return false;
  const f = canvasFrame(engine);
  if (!f) return false;
  // World px per css px, through the stage's own transform (the view's zoom included).
  const a = worldPoint(engine, { clientX: f.rect.left, clientY: f.rect.top });
  const b = worldPoint(engine, { clientX: f.rect.left + 100, clientY: f.rect.top + 100 });
  const sx = (b.x - a.x) / 100 || f.k;
  const sy = (b.y - a.y) / 100 || f.k;
  const want = decorDragTarget({ from: press.from, dx: (e.clientX - press.x) * sx, dy: (e.clientY - press.y) * sy, playerX: engine.player?.x ?? 0 });
  const span = panSpan();
  decorCamX = clampRoomX(want.x, { left: span.left, right: span.right, view: engine.camera?.w || 960 });
  if (want.y != null) {
    const range = decorVerticalRange(engine);
    const from = press.from.y ?? (ceilingInHand() ? range.ceiling : range.floor);
    decorPan = Math.max(range.lo, Math.min(range.hi, Math.round(from + want.y)));
  }
  engine.setData('homeTouchPan', `${Math.round(decorCamX)},${decorPan ?? ''}`);
  return true;
}

/**
 * PURE: where a finger's drag puts the decorate camera. `from` is the camera when the finger went
 * down ({ x, y }: x the centre in world px or null for the avatar's, y the look or null), dx / dy
 * the finger's travel in world px. Returns { x, y } with y the look change (null when none).
 */
export function decorDragTarget({ from = {}, dx = 0, dy = 0, playerX = 0 } = {}) {
  const x = Math.round((from.x ?? playerX) - dx);
  const y = Math.round(-dy) || null;
  return { x, y };
}

function releaseCameraLook(engine) {
  setAvatarHidden(engine, false);
  decorPan = null;
  decorCamX = null;
  heldPan.clear();
  const now = engine?.cameraLook;
  if ((lastLook.x || lastLook.y) && now && now.x === lastLook.x && now.y === lastLook.y) engine.setCameraLook(0, 0);
  lastLook = { x: 0, y: 0 };
}

/**
 * The house's side walls (inc_homes.js walls 76 px inside each end; tower.js
 * floor_start 130). A house with its back yard is open on the left
 * (homes_rebuild_floor left-open): the yard's far end is the bound, and the
 * house's left end is a wall only above the way in (the outer wall over the
 * frame_open post, homes_rebuild_rooms 619-633), so a jump cannot carry you
 * through it.
 */
let lastWallX = null;
function keepInsideWalls(engine) {
  const room = scene?.background?.room;
  const p = engine.player;
  if (!room || !p || !Number.isFinite(p.x)) return;
  const x0 = roomX0();
  if (room.leftOpen) {
    const wallX = x0 + 8;
    const was = lastWallX;
    // #1081: a one-floor house's roof (feet on it or over it) runs on past the wall's top, out over the yard.
    const overRoof = Number.isFinite(room.roofY) && p.y <= room.roofY + 4;
    if (was != null && !overRoof && (was < wallX) !== (p.x < wallX) && p.y - AVATAR_HEAD < room.openTop) {
      p.x = was < wallX ? wallX - 1 : wallX + 1;
      p.vx = 0;
    }
  }
  // Your apartment (js/apartment.js / js/bog-apartment.js): Froughtful Villa is completely enclosed underground.
  // I745: on a taller house's roof the walk goes on to its left end, and off it into the yard (stepRoofFall).
  const upperRoof = !room.leftOpen && Number.isFinite(room.roofY) && p.y <= room.roofY + 4;
  const lo = upperRoof ? 0 : room.bogApartment === true ? BOG_APARTMENT.walkLeft : Number.isFinite(room.walkLeft) ? x0 + room.walkLeft : room.leftOpen ? 12 : x0 + room.innerLeft + 12;
  const hi = room.bogApartment === true ? BOG_APARTMENT.walkRight : Number.isFinite(room.walkRight) ? x0 + room.walkRight : x0 + room.innerRight - 12;
  // #854: out on a tower apartment balcony's ledge or past it (the open air) no wall holds you.
  const out = (room.apartment === true && !room.bogApartment && apartmentOutside(p)) || room.backOpen === true;
  if (p.x < lo && !out) {
    p.x = lo;
    if (p.vx < 0) p.vx = 0;
  } else if (p.x > hi) {
    p.x = hi;
    if (p.vx > 0) p.vx = 0;
  }
  lastWallX = p.x;
}

// ---------------------------------------------------------------------------
// Wear from use on the home street
// ---------------------------------------------------------------------------

/**
 * #1104: what one use of a Patch wears it by, as Glitch's home Patch wore: 5 a dig (patch.js 614,
 * addWear(5)) and, with a tree grown on it, each harvest's yield times its base cost (include/trants.js
 * 298 and 419, wood_tree.js 768: addWear(proto.base_cost * count)). The wear goes with the plot from
 * Patch to Seedling to tree and back (patch.js 750, patch_seedling.js 146, include/trants.js 748-773), so
 * the tree's harvests wear the Patch it stands on. Tending, planting, petting and watering wear nothing.
 * `detail.yield` is the harvest's items ({ class: count }). 0 when the counter is no Patch use.
 */
export const PATCH_DIG_WEAR = 5;
export function patchUseWear(counter, detail = null) {
  if (counter === 'patches:dug') return PATCH_DIG_WEAR;
  if (!/^(?:trant_(?:fruit|egg|bean|bubble|spice|gas)|wood_tree):harvest$/.test(String(counter))) return 0;
  let wear = 0;
  for (const [cls, n] of Object.entries(detail?.yield || {})) wear += itemBaseCost(cls) * Math.max(0, Math.floor(Number(n) || 0));
  return wear;
}

/** #1104: the live Patch whose patches-feature plot is `plotKey` (`<patch|patch_dark>:<index>`), or null. */
export function patchItemForPlot(items, plotKey) {
  if (!plotKey) return null;
  return livePatchSlots(items || []).find((row) => row.key === plotKey)?.item || null;
}

/** #1429: the live Garden whose saved garden state is `garden`, or null. */
export function gardenItemFor(st, garden) {
  if (!st || !garden) return null;
  return liveItems(st.items || []).find((row) => st.gardens?.[row.id] === garden) || null;
}

function wearFromEvent(engine, counter, detail = null) {
  if (!scene || !inYard()) return;
  if (detail?.plotKey) {
    const n = patchUseWear(counter, detail);
    const item = n > 0 ? patchItemForPlot(activeCult().items, detail.plotKey) : null;
    if (item) wearItem(engine, item.id, n);
    return;
  }
  if (/^(garden_harvest|herb_harvest):/.test(counter)) {
    const isHerb = counter.startsWith('herb_harvest:');
    // #1429: wear only the exact harvested garden; if detail.garden is not on this yard, wear nothing.
    const item = detail?.garden
      ? gardenItemFor(activeCult(), detail.garden)
      : nearestCultivation(engine, ['garden'], (it) => (cultivationDef(it.protoClass)?.gardenType === 'herb') === isHerb);
    if (item) wearItem(engine, item.id, 1);
    return;
  }
  // G778 (#360): a rock wears once each time it is mined out, not each swing (include/mining.js
  // 388-389: addWear only when chunks_remaining reaches 0; game.js emits rocks_depleted then).
  // #1450: wear only the exact mined rock; when detail.cultivationId is passed, never fall back to an adjacent rock.
  const rockMatch = /^rocks_depleted:(rock_[a-z]+_\d+)$/.exec(counter);
  if (!rockMatch) return;
  const item = detail?.cultivationId != null
    ? liveItems(activeCult().items).find((r) => r.id === Number(detail.cultivationId)) || null
    : nearestCultivation(engine, ['rock'], (it) => rockClassFor(it.endClass) === rockMatch[1]);
  if (!item) return;
  wearItem(engine, item.id, 1);
}

/** One use of a cultivation (addWear); a worn-out one becomes its proto. */
function wearItem(engine, id, n = 1, st = activeCult()) {
  const result = addWear(st, id, n, qaWear(engine));
  if (result.depleted) {
    // include/garden.js onDepleted + harvest (580-584), countEmptyPlots: a worn-out garden
    // with plots still growing stays until they are picked; its empty plots show the
    // depleted soil (GardenPlotView mature_level 5).
    const garden = st.gardens?.[id];
    if (garden?.plots && Object.values(garden.plots).some((p) => p && p.state !== 'clean' && p.state !== 'dirty')) {
      if (!garden.depleted) {
        garden.depleted = true;
        engine.save();
        engine.refreshHomeScene?.();
      }
      return result;
    }
    depleteItem(engine, id, {}, st);
    engine.refreshHomeScene?.();
  }
  return result;
}

/**
 * MPVISIT (features/yard-verbs-mp-feature.js): a visitor's swing at a rock on
 * my home street wears its cultivation as my own swing does (wearFromEvent);
 * a worn-out one turns into its proto. Returns addWear's answer, or null.
 */
/** A use off one of my cultivations (yard 'back': the back yard's, G1018), as my own use wears it. */
export function wearHomeCultivation(engine, itemId, n = 1, yard = 'street') {
  const st = yard === 'back' ? backCult : yard === 'tree' ? treeCult : yard === 'bog_cellar' ? bogCult : cult;
  if (!st) return null;
  if (!st.items.some((row) => row.id === Number(itemId) && !row.depleted)) return null;
  return wearItem(engine, Number(itemId), n, st);
}

function wearFromNodes(engine, now) {
  if (!scene || !inYard() || now - lastNodeCheck < 2000) return;
  lastNodeCheck = now;
  const st = activeCult();
  const slot = engine.streetSlot('resource-nodes', yardTsid(st));
  const keys = nodeKeyMap(st.items, now);
  for (const item of [...st.items]) {
    const nodeKeys = keys.get(item.id) || [];
    if (!nodeKeys.length) continue;
    const used = nodeKeys.reduce((sum, key) => sum + (slot.nodes?.[key]?.totalHarvests || 0), 0);
    if (used > item.wear) {
      const result = wearItem(engine, item.id, used - item.wear, st);
      if (result.depleted) return;
    }
  }
}

// ---------------------------------------------------------------------------
// QA demo + autoplay
// ---------------------------------------------------------------------------

/** QA &homefurniture=furniture_rug,furniture_painting: one of each into furniture storage, once. */
let demoFurnitureDone = false;
function demoFurniture(engine) {
  const raw = String(engine.param('homefurniture') || '');
  if (demoFurnitureDone || !raw) return;
  demoFurnitureDone = true;
  // #1189 QA: `class:upgradeId` puts that style in storage (furniture_bench:629, the Mossy Uralia Log Bench).
  for (const entry of raw.split(',').map((c) => c.trim())) {
    const [cls, style] = entry.split(':');
    if (!furnitureDef(cls)) continue;
    houseDecor.storage[cls] = (houseDecor.storage[cls] || 0) + 1;
    if (style) {
      houseDecor.styles ||= {};
      (houseDecor.styles[cls] ||= []).push({ upgradeId: style });
    }
  }
}

/**
 * QA (G153): &homefloordemo=door puts a Door in furniture storage and the
 * next floor's materials (#766) and a Construction Tool in the pack and opens Decorate on the ground floor; =built also
 * builds the second floor at once (a Door at room x 600 and its floor); =built3 the third too
 * (=built3up then stands on the second floor); =open (#766) sets the Door down at room x 600 and
 * opens its Build a New Floor project, priced for the house (&homesegments= for another width).
 */
let floorDemoDone = false;
function floorDemo(engine) {
  const want = String(engine.param('homefloordemo') || '');
  if (!want || floorDemoDone || houseFloorHere() !== 0) return;
  floorDemoDone = true;
  if ((want === 'built' || want === 'built3' || want === 'built3up') && floorCount(floors) === 1 && !floors.pending) {
    houseDecor.placed.push({ id: houseDecor.nextId++, classTsid: DOOR_CLASS, slot: 'floor', x: 600, y: floorRestY(DOOR_CLASS), facingRight: true, z: 1, on: null });
    noteDoorPlaced(floors, 0, houseDecor.nextId - 1);
    addFloor(floors, houseDecor);
    // G1284: =built3 builds the third floor too (a Door at room x 300 on the second floor); =built3up then stands on the second.
    if (want === 'built3' || want === 'built3up') {
      const second = houseFloorDecor(1);
      second.placed.push({ id: second.nextId++, classTsid: DOOR_CLASS, slot: 'floor', x: 300, y: floorRestY(DOOR_CLASS), facingRight: true, z: 1, on: null });
      noteDoorPlaced(floors, 1, second.nextId - 1);
      addFloor(floors, houseDecor);
      if (want === 'built3up') floors.at = 1;
    }
    doorLast = 'demo:built';
    engine.save();
    setTimeout(() => engine.refreshHomeScene?.(), 0);
    return;
  }
  if (floorCount(floors) === 1 && !floors.pending && !decor.placed.some((row) => row.classTsid === DOOR_CLASS)) {
    houseDecor.storage[DOOR_CLASS] = Math.max(1, houseDecor.storage[DOOR_CLASS] || 0);
  }
  // #766: what the next floor takes (quest.js onJobStart), and a Construction Tool for its work.
  for (const [cls, n] of Object.entries(nextFloorCost(floors, houseDecor)?.items || {})) engine.inv[cls] = Math.max(n, engine.inv[cls] || 0);
  if (!engine.inv.construction_tool) engine.inv.construction_tool = 1;
  engine.refreshPack?.();
  engine.updateHud?.();
  if (want === 'open' && floorCount(floors) === 1 && !floors.pending) {
    houseDecor.storage[DOOR_CLASS] = Math.max(0, (houseDecor.storage[DOOR_CLASS] || 0) - 1);
    houseDecor.placed.push({ id: houseDecor.nextId++, classTsid: DOOR_CLASS, slot: 'floor', x: 600, y: floorRestY(DOOR_CLASS), facingRight: true, z: 1, on: null });
    noteDoorPlaced(floors, 0, houseDecor.nextId - 1);
    doorLast = 'demo:open';
    engine.save();
    // After the room is drawn again (a street clear closes the project panel).
    setTimeout(async () => {
      await engine.refreshHomeScene?.();
      if (await registerDoorJob(engine)) projectApi.open(engine, doorJobId(floors));
    }, 0);
    return;
  }
  doorLast = 'demo:door';
  setMode(engine, 'decorate');
}

/**
 * QA (I345): &finderdemo=1 (with &homedemo=interior&homefloordemo=built) stocks the house for the Finder once: a
 * cabinet and a display box on the ground floor, a Refrigerator and a cabinet upstairs, furniture in storage;
 * =look learns Eyeballery too (Look inside from anywhere).
 */
let finderDemoDone = false;
function finderDemo(engine) {
  const want = qaHandlesAllowed() ? String(engine.param('finderdemo') || '') : '';
  if (!want || finderDemoDone || houseFloorHere() !== 0) return;
  finderDemoDone = true;
  const put = (room, classTsid, x, more) => room?.placed.push({ id: room.nextId++, classTsid, slot: 'floor', x, y: floorRestY(classTsid), facingRight: true, z: 1, on: null, upgradeId: '', ...more });
  const slots = (size, list) => Array.from({ length: size }, (_, i) => (list[i] ? { classTsid: list[i][0], count: list[i][1] } : null));
  put(houseDecor, 'bag_furniture_cabinet', 400, { contents: slots(32, [['cherry', 148], ['plank', 40], null, ['apple', 63], ['metal_rod', 12], ['beryl', 90]]) });
  put(houseDecor, 'bag_furniture_sdb', 700, { display: { classTsid: 'cherry', count: 30 } });
  put(houseFloorDecor(1), 'bag_furniture_refrigerator', 350, { contents: slots(64, [['cherry', 160], ['milk_butterfly', 24], ['cheese', 18], ['hooch', 6], ['cherry', 22]]) });
  put(houseFloorDecor(1), 'bag_furniture_cabinet', 850, { contents: slots(32, [null, ['hooch', 14], ['plank', 60]]) });
  houseDecor.storage.furniture_armchair = (houseDecor.storage.furniture_armchair || 0) + 2;
  if (want === 'look') engine.grantSkill?.('eyeballery_1');
  engine.save();
  setTimeout(() => engine.refreshHomeScene?.(), 0);
}

/**
 * QA (#669): &homeholedemo=<style>[@<room x>] sets that fall-through rug (js/home-floor-holes.js
 * FALL_THROUGH, e.g. 310 or 353) down on the upper floor you first stand on (once; with
 * &homefloordemo=built3up, the second floor), at room x 800 unless given.
 */
let holeDemoDone = false;
function holeDemo(engine) {
  const raw = String(engine.param('homeholedemo') || '');
  if (!raw || holeDemoDone || !holeFloorHere()) return;
  holeDemoDone = true;
  const [style, at] = raw.split('@');
  const row = FALL_THROUGH.find((r) => String(r.upgradeId) === style);
  if (!row) return;
  decor.storage[row.classTsid] = (decor.storage[row.classTsid] || 0) + 1;
  decor.styles = decor.styles || {};
  decor.styles[row.classTsid] = [...(decor.styles[row.classTsid] || []), { upgradeId: row.upgradeId }];
  const styles = decor.styles[row.classTsid];
  const res = placeFurniture(decor, {}, row.classTsid, { x: Number(at) || 800 }, { style: styles.length - 1 });
  if (!res.ok) return;
  engine.save();
  renderFurniture(engine);
  publish(engine);
}

/**
 * QA (#782): &houseradiodemo=owned puts a bought House Radio in furniture storage; =placed[@x][:pick]
 * also stands it on the ground floor at room x (520 unless given; `,<plat>` picks its plat: bookshelf, chair or front), playing `pick` (region:<hub>,
 * track:<id>, blocks; the same as the street radio unless given). Once, on the ground floor.
 * #995: =apartment[@x][:pick] stands it in your apartment instead, once you are in it; =treehouse[@x][:pick]
 * in your treehouse (lane treehome1206).
 */
let houseRadioDemoDone = false;
function houseRadioDemo(engine) {
  const raw = String(engine.param('houseradiodemo') || '');
  if (!raw || houseRadioDemoDone) return;
  const cut = raw.indexOf(':');
  const pick = cut < 0 ? '' : raw.slice(cut + 1);
  const [want, spot = ''] = (cut < 0 ? raw : raw.slice(0, cut)).split('@');
  if (want === 'apartment' ? !inApartment() : want === 'treehouse' ? !inTreehouse() : houseFloorHere() !== 0) return;
  houseRadioDemoDone = true;
  const [at, plat] = spot.split(',');
  const st = houseRadioState();
  houseDecor.houseRadio = normalizeHouseRadio({ ...st, owned: true, on: true, pick: pick || st.pick });
  if (!houseRadioStands() && !houseDecor.storage[HOUSE_RADIO_CLASS]) houseDecor.storage[HOUSE_RADIO_CLASS] = 1;
  if (want === 'placed' && !houseRadioStands()) placeFurniture(houseDecor, {}, HOUSE_RADIO_CLASS, { x: Number(at) || 520, ...(plat ? { plat } : {}) });
  if (want === 'apartment' && !houseRadioStands()) placeFurniture(apartmentDecor(), {}, HOUSE_RADIO_CLASS, { x: Number(at) || 400, ...(plat ? { plat } : {}) });
  if (want === 'treehouse' && !houseRadioStands()) placeFurniture(treehouseDecor(), {}, HOUSE_RADIO_CLASS, { x: Number(at) || 300, ...(plat ? { plat } : {}) });
  engine.save();
  renderFurniture(engine);
  publish(engine);
}

function demoSetup(engine) {
  // QA (ARRANGE): &nudgery=2 learns Nudgery I and II (the grid, guides, nudging, swapping); &nudgery=1 Nudgery I only.
  // Never online off a developer's machine (qaHandlesAllowed): a grant there would be a free skill.
  const nudgeryQa = qaHandlesAllowed() ? engine.param('nudgery') : null;
  // &nudgery=3 learns Nudgery III, Steward too (several pieces, line up, space evenly, tilt, layouts).
  if (['1', '2', '3'].includes(nudgeryQa) && engine.grantSkill) {
    for (const id of ['nudgery_1', 'nudgery_2', 'nudgery_3'].slice(0, Number(nudgeryQa))) if (!engine.learnedSkills.includes(id)) engine.grantSkill(id);
  }
  // QA (ARRANGE): homesFeature.homeArrange's actions ('undo', 'redo', 'nudge', 'grid', 'select', 'state'), with &nudgery= or &homedemo=.
  // QA: &homegrid=fine|medium|coarse|off and &homeguides=0|1 set the remembered grid and guides.
  const gridQa = qaHandlesAllowed() ? engine.param('homegrid') : null;
  if (gridQa) arrangePrefs = saveArrangePrefs(arrangeStorage(), { ...arrangePrefs, grid: gridQa, lastGrid: gridQa === 'off' ? arrangePrefs.lastGrid : gridQa });
  if (engine.param('homeguides') === '0' || engine.param('homeguides') === '1') arrangePrefs = saveArrangePrefs(arrangeStorage(), { ...arrangePrefs, guides: engine.param('homeguides') === '1' });
  floorDemo(engine);
  finderDemo(engine);
  holeDemo(engine);
  houseRadioDemo(engine);
  demoFurniture(engine);
  campfireDemo(engine);
  // QA: &homestyledemo=open opens Change Style on the home street once.
  if (!styleDialogDemoDone && scene?.room === 'street' && engine.param('homestyledemo') === 'open') {
    styleDialogDemoDone = true;
    setTimeout(() => openStyleDialog(engine), 300);
  }
  // QA: &wotddemo=N puts N Wine of the Dead in the pack (the pour pack verb) and,
  // on the home street, stands you 120 px left of the first rock, garden or patch
  // (else the Tower). &wotdtarget=patch picks the yard's Patch, and
  // &wotdtree=<trant class> (trant_bean, wood_tree ...) grows a tree on it first.
  const wotd = Math.floor(Number(engine.param('wotddemo')) || 0);
  const wotdTree = engine.param('wotdtree');
  if (wotd > 0 && wotdTree && GROWN_TREE_LABELS[wotdTree] && scene?.room === 'street' && !wotdTreeDone) {
    const { item: patch, key } = livePatchSlots(cult.items)[0] || {};
    if (key) {
      wotdTreeDone = true;
      const slot = engine.streetSlot('patches', yardTsid(cult));
      const now = Date.now();
      const plot = createPlot(patch.endClass, { now, seed: key });
      plot.stage = 'seedling';
      plot.seedling = { trantClass: wotdTree, beanClass: 'bean_bean', plantedAt: now, minAt: now, maxAt: now, upgradeGrowLevel: 0, petted: 3, petters: 0, growLevel: 4, thirdPetAt: now };
      growTree(plot, now);
      slot.plots = { ...(slot.plots || {}), [key]: plot };
      engine.save();
      setTimeout(() => engine.refreshHomeScene?.(), 0);
    }
  }
  if (wotd > 0 && !wotdDemoDone) {
    wotdDemoDone = true;
    if (countItem(engine.inv, WOTD) < wotd) engine.inv[WOTD] = wotd;
    engine.updateHud();
  }
  if (wotd > 0 && scene?.room === 'street' && !wotdPlaced) {
    const wantPatch = engine.param('wotdtarget') === 'patch' || Boolean(wotdTree);
    const item = (wantPatch && cult.items.find((row) => !row.depleted && cultivationDef(row.protoClass)?.kind === 'patch'))
      || cult.items.find((row) => !row.depleted && cultivationDef(row.protoClass)?.kind !== 'tower') || towerItem(cult);
    if (item && engine.player) {
      wotdPlaced = true;
      setTimeout(() => {
        if (!engine.player || scene?.room !== 'street') return;
        engine.player.x = cultivationWorldX(item) - 120;
        engine.snapCamera?.();
        engine.setData('homePourDemo', `${item.id}:${cultivationDef(item.protoClass).label}`);
      }, 800);
    }
  }
  // QA: &homeyarddemo=cultivate (with homedemo=interior): a lived-in back yard, Cultivate open.
  if (!yardDemoDone && inHouse() && engine.param('homeyarddemo') === 'cultivate') {
    yardDemoDone = true;
    if ((engine.pc.level || 1) < 12) {
      engine.pc.xp = Math.max(engine.pc.xp || 0, XP_FOR_LEVEL[10]);
      engine.pc.level = 12;
    }
    const auto = String(engine.param('homeautoplay') || '');
    // =max: enough iMG for every expansion left (Landgrabber's yard half).
    engine.pc.imagination = Math.max(engine.pc.imagination || 0, auto === 'max' ? 40_000 : 20_000);
    engine.updateHud();
    const go = () => {
      setMode(engine, 'cultivate');
      if (auto === '1') runCultivateAutoplay(engine);
      else if (auto === 'max') runYardMaxAutoplay(engine);
    };
    if (!backCult.items.length) {
      cultivateDemoYard(backCult, Date.now() - 5 * 60_000);
      engine.save();
      setTimeout(() => engine.refreshHomeScene?.().then(go), 0);
      return;
    }
    go();
    return;
  }
  if (demoDone || !scene) return;
  const demo = String(engine.param('homedemo') || '').toLowerCase();
  if (demo !== 'decorate' && demo !== 'cultivate') return;
  demoDone = true;
  if (demo === 'decorate' && scene.room === 'interior') {
    if (decor.wall === 'grey_unfinished' && decor.floor === 'starter_crappy') {
      // First run: tidy the starter layout away and show a finished room.
      for (const row of [...decor.placed]) if (placedItem(decor, row.id)) pickUpFurniture(decor, row.id);
      furnishDemoRoom(decor);
      setHomeTexture(decor, 'wall', 'creamy_stripes');
      setHomeTexture(decor, 'floor', 'woodpanel');
      setHomeTexture(decor, 'ceiling', 'whitewood_ceiling');
    }
    decor.storage.furniture_armchair = (decor.storage.furniture_armchair || 0) + 1;
    // QA (BUILDER): &homesegments=N grows the demo house to N wall segments (up to 20) through the expand rules.
    const wantSegs = Math.min(20, Math.floor(Number(engine.param('homesegments')) || 0));
    let grew = false;
    while (!inTower() && decor.wallSegments < wantSegs) {
      engine.inv.wall_segment = (engine.inv.wall_segment || 0) + floorCount(floors);
      if (!expandHouseFloors(floors, houseDecor, engine.inv).ok) break;
      grew = true;
    }
    if (grew) setTimeout(() => engine.refreshHomeScene?.(), 0);
    engine.inv.musicblock_d_blue_05 = Math.max(3, engine.inv.musicblock_d_blue_05 || 0);
    engine.inv.wall_segment = Math.max(1, engine.inv.wall_segment || 0);
    scene.background?.redraw?.();
    renderFurniture(engine);
    setMode(engine, 'decorate');
    // QA (G369): the placed pieces, a piece's middle in client px, and setting one down to try.
    globalThis.groddleHomePieces = {
      list: () => decor.placed.map((row) => ({ id: row.id, classTsid: row.classTsid, x: row.x, y: row.y, upgradeId: row.upgradeId || '', light: pieceLightLevel(row), underLight: hasUnderLight(row), ...(isFireplace(row) ? { lit: fireplaceLit(row) } : {}) })),
      // QA (#1152): a light's dimmer (0..1), the room's switch, a shelf's under-shelf light, the picker open on a piece.
      light: (id, level) => setLightFor(engine, id, level),
      roomLights: (on) => setRoomLightsFor(engine, on),
      underLight: (id, on = true) => toggleUnderLightFor(engine, id, on),
      // QA (#1173): light (true) or put out (false) a Fireplace's fire.
      fire: (id, on = true) => toggleFireFor(engine, id, on),
      lightPicker: (id) => openLightPicker(engine, id),
      // QA (#1539): Only this one; a Light Switch flipped, wired (Decorate's Wire mode) and what it works.
      onlyThis: (id) => onlyThisLightFor(engine, id),
      flip: (id) => flipSwitchFor(engine, id),
      wiring: () => wiring?.id ?? null,
      wireMode: (id) => beginWiring(engine, id),
      wires: (id) => wiredLights(placedItem(decor, id), decor.placed).map((row) => row.id),
      switchOn: (id) => switchIsOn(placedItem(decor, id), decor.placed, switchBuiltIn(placedItem(decor, id), decor.placed)),
      point: (id) => {
        const b = furnitureBounds(placedItem(decor, id));
        return clientPoint(engine, roomX0() + b.x + b.w / 2, b.y + b.h / 2);
      },
      place: (classTsid, x) => {
        decor.storage[classTsid] = (decor.storage[classTsid] || 0) + 1;
        const res = placeFurniture(decor, engine.inv, classTsid, { x }, { from: 'storage' });
        setTimeout(() => engine.refreshHomeScene?.(), 0);
        return res.item?.id ?? null;
      },
      // QA (#1095): a placed piece in a style ('' plain), as Change Style leaves it.
      style: (id, upgradeId = '') => {
        const row = placedItem(decor, id);
        if (!row) return false;
        row.upgradeId = String(upgradeId || '');
        engine.save?.();
        setTimeout(() => engine.refreshHomeScene?.(), 0);
        return true;
      },
      // QA (#1095): one of a pack class let go at room point (x, y) where a pack drag lets go (stackSpotAt,
      // dropPackStackAt): { x, y, on } of where it rests, or null.
      setDown: (classTsid, x, y) => {
        if (!countItem(engine.inv, classTsid)) addItem(engine.inv, classTsid, 1);
        const target = stackSpotAt({ x, y });
        const res = engine.dropPackStackAt?.(classTsid, 1, target.x + roomX0(), target.y, { floor: target.on == null, merge: false, ...(target.on != null ? { on: target.on } : {}) });
        return res ? { x: target.x, y: target.y, on: target.on ?? null } : null;
      },
      mode: () => mode,
      // #1074: a world point in client px; the Icons and Garden Gnomes set down in this room, each with its middle in client px.
      client: (x, y) => clientPoint(engine, x, y),
      things: () => placedThings(engine).map((t) => {
        const b = t.box();
        return { key: thingKey(t), x: t.row.x, y: t.row.y, on: t.row.on ?? null, point: clientPoint(engine, b.x + b.w / 2, b.y + b.h / 2) };
      }),
      selected: () => selected,
      // QA (#1017): `n` of a class into furniture storage or the pack, and a trophy case's slots (classes, or null).
      store: (classTsid, n = 1) => {
        decor.storage[classTsid] = (decor.storage[classTsid] || 0) + n;
        renderBar(engine);
        return decor.storage[classTsid];
      },
      pack: (classTsid, n = 1) => {
        addItem(engine.inv, classTsid, n);
        engine.refreshPack?.();
        return countItem(engine.inv, classTsid);
      },
      caseSlots: (id, slots = undefined) => {
        const row = placedItem(decor, id);
        if (!row || !isTrophyCaseClass(row.classTsid)) return null;
        if (slots !== undefined) {
          row.trophies = slots;
          engine.save?.();
          setTimeout(() => engine.refreshHomeScene?.(), 0);
        }
        return row.trophies || [];
      },
      stored: (classTsid) => decor.storage[classTsid] || 0,
      packed: (classTsid) => countItem(engine.inv, classTsid),
      // QA (#314): a placed Storage Display Box shows `count` of a class (its icon fitted to 34 px).
      show: (id, classTsid, count = 1) => {
        const row = placedItem(decor, id);
        if (!row || row.classTsid !== 'bag_furniture_sdb') return false;
        row.display = { classTsid, count };
        renderFurniture(engine);
        return true;
      },
    };
    // QA (I394): &homeanimdemo=1 styles the demo room with animated pieces (furnishAnimDemo).
    if (engine.param('homeanimdemo')) furnishAnimDemo(engine);
    // QA (#1060): &homelampdemo=1 lights the demo room with lit lamps (furnishLampDemo).
    if (engine.param('homelampdemo')) furnishLampDemo(engine);
    // QA (#1539): &switchdemo=1 hangs a Light Switch by the door wired to the demo room's floor lamps (with &homelampdemo=1).
    if (engine.param('switchdemo')) furnishSwitchDemo(engine);
    // QA (#1173): &homefiredemo=1 sets down Fireplaces, lit (furnishFireDemo).
    if (engine.param('homefiredemo')) furnishFireDemo(engine);
    // QA (#1382): &homegreenhousedemo=1 applies test_greenhouse_ceiling to the room.
    if (engine.param('homegreenhousedemo')) {
      setHomeTexture(decor, 'ceiling', 'test_greenhouse_ceiling', { includeLab: true, labTier: 5 });
      scene?.background?.redraw?.();
      syncHouseRoofHatchTexture(engine);
      renderBar(engine);
    }
    // QA (#1380 / I510): &homescreendemo=1 places room divider screens (Flat, Angled Left, Angled Right) + Portrait Snap Frame.
    if (engine.param('homescreendemo')) {
      decor.storage.furniture_roomdeco = Math.max(decor.storage.furniture_roomdeco || 0, 3);
      decor.storage.furniture_snap_frame = Math.max(decor.storage.furniture_snap_frame || 0, 2);
      const s1 = placeFurniture(decor, engine.inv, 'furniture_roomdeco', { x: 300 }, { from: 'storage' })?.item;
      const s2 = placeFurniture(decor, engine.inv, 'furniture_roomdeco', { x: 520 }, { from: 'storage' })?.item;
      const s3 = placeFurniture(decor, engine.inv, 'furniture_roomdeco', { x: 740 }, { from: 'storage' })?.item;
      if (s1) { s1.upgradeId = '175'; angleFurniture(decor, s1.id, -1); }
      if (s2) { s2.upgradeId = '176'; }
      if (s3) { s3.upgradeId = '173'; angleFurniture(decor, s3.id, 1); }
      const sf1 = placeFurniture(decor, engine.inv, 'furniture_snap_frame', { x: 410, y: 420 }, { from: 'storage' })?.item;
      if (sf1) toggleSnapFrameOrientation(decor, sf1.id, 'portrait');
      if (s2) selected = { kind: 'furniture', id: s2.id };
      renderFurniture(engine);
      renderBar(engine);
    }
    if (engine.param('homeautoplay') === '1') runDecorateAutoplay(engine);
    else if (engine.param('furnupautoplay')) runFurnUpAutoplay(engine, String(engine.param('furnupautoplay')));
  } else if (demo === 'cultivate' && scene.room === 'street') {
    // Level 12 opens every cultivation class (inc_cultivation.js gates top out at 10).
    if ((engine.pc.level || 1) < 12) {
      engine.pc.xp = Math.max(engine.pc.xp || 0, XP_FOR_LEVEL[10]);
      engine.pc.level = 12;
    }
    engine.pc.imagination = Math.max(engine.pc.imagination || 0, 20_000);
    engine.updateHud();
    if (!cult.items.length) {
      cultivateDemoYard(cult, Date.now() - 5 * 60_000);
      engine.save();
      // Rebuild after this render finishes (never re-enter renderHomeScene).
      setTimeout(() => {
        engine.refreshHomeScene?.().then(() => {
          setMode(engine, 'cultivate');
          if (engine.param('homeautoplay') === '1') runCultivateAutoplay(engine);
          else if (String(engine.param('homeautoplay') || '').startsWith('restore')) runRestoreAutoplay(engine);
        });
      }, 0);
      return;
    }
    setMode(engine, 'cultivate');
    if (engine.param('homeautoplay') === '1') runCultivateAutoplay(engine);
    else if (String(engine.param('homeautoplay') || '').startsWith('restore')) runRestoreAutoplay(engine);
  }
}

/**
 * Run QA steps [label, fn, wait]: each fn returns whether the game took it (its
 * result's ok), and the run ends on 'done' only if every step was taken
 * (G971, js/autoplay-log.js; else hollow:done, homeAutoplaySteps says which).
 */
function step(steps, engine) {
  let i = 0;
  const log = autoplayLog(steps.map(([label]) => label));
  const next = () => {
    engine.setData('homeAutoplaySteps', log.summary());
    if (i >= steps.length) {
      engine.setData('homeAutoplay', log.finish('done'));
      return;
    }
    const [label, fn, wait = 700] = steps[i++];
    try {
      log.step(label, fn() === true);
      engine.setData('homeAutoplay', label);
    } catch (err) {
      engine.setData('homeAutoplay', `error:${label}:${err.message}`);
      return;
    }
    autoplay = setTimeout(next, wait);
  };
  autoplay = setTimeout(next, 900);
}

function runDecorateAutoplay(engine) {
  let armchair = null;
  step([
    ['place', () => {
      beginPlacing(engine, 'furniture_armchair');
      const r = placeAtPointer(engine, { x: 760, y: GROUND_Y });
      armchair = r?.item?.id;
      return Boolean(r?.ok !== false && armchair);
    }],
    ['move', () => {
      if (!armchair) return false;
      beginMove(engine, armchair);
      return placeAtPointer(engine, { x: 700, y: GROUND_Y })?.ok === true;
    }],
    ['flip', () => {
      if (!armchair) return false;
      selected = { kind: 'furniture', id: armchair };
      return runFurnitureAction(engine, 'flip')?.ok === true;
    }],
    // Make It Yours QA (ours, 2026-12-19): a free style saved on it, as the picker's save does.
    ['style', () => {
      const piece = armchair ? placedItem(decor, armchair) : null;
      const free = piece ? listUpgrades(piece, furnitureDef(piece.classTsid).label).find((row) => !row.current && !row.paid) : null;
      return Boolean(free) && saveFurnitureUpgrade(engine, armchair, free.id)?.ok === true;
    }],
    ['wallpaper', () => applySwatch(engine, 'wall', 'brown_molding')?.ok === true],
    ['segment', () => applySwatch(engine, 'wall', 'red_brick', { segment: 3 })?.ok === true],
    ['floor', () => applySwatch(engine, 'floor', 'woodpanel_3_floor')?.ok === true],
    ['ceiling', () => applySwatch(engine, 'ceiling', 'wood')?.ok === true],
    ['display', () => {
      const box = decor.placed.find((row) => row.classTsid === 'bag_furniture_sdb');
      if (!box) return false;
      selected = { kind: 'furniture', id: box.id };
      return runFurnitureAction(engine, 'deposit', 'musicblock_d_blue_05')?.ok === true;
    }],
    ['pickup', () => {
      if (!armchair) return false;
      selected = { kind: 'furniture', id: armchair };
      return runFurnitureAction(engine, 'pickup')?.ok === true;
    }],
    ['expand', () => {
      tab = 'house';
      return expandHouse(engine)?.ok === true;
    }, 1400],
  ], engine);
}

function runCultivateAutoplay(engine) {
  const cultivateStep = ['cultivate', () => {
    const st = activeCult();
    beginCultivate(engine, 'proto_dirt_pile');
    const layout = homeStreetLayout(st);
    const tries = isBackYard(st) ? [-1050, -1250, -900, -1400] : [-420, -260, 1500, 640, 900];
    const rx = tries.find((x) => placementCheck(st, 'proto_dirt_pile', x).ok) ?? (isBackYard(st) ? nearestFreeRx(st, 'proto_dirt_pile', tries[0]) : null) ?? 600;
    const before = st.items.length;
    const r = placeAtPointer(engine, { x: layout.houseX + rx, y: yardGroundY(st) });
    return r?.ok !== false && activeCult().items.length === before + 1;
  }, 1500];
  const removeStep = ['remove', () => {
    const st = activeCult();
    const last = st.items[st.items.length - 1];
    if (!last) return false;
    selected = { kind: 'cultivation', id: last.id };
    return removeSelected(engine)?.ok === true;
  }, 1500];
  // The demo back yard is full: expand it first, then cultivate the new ground.
  if (isBackYard(activeCult())) {
    step([['expand', () => growYard(engine, 'left')?.ok === true, 1500], cultivateStep, removeStep], engine);
    return;
  }
  step([cultivateStep, ['expand', () => growYard(engine, 'right')?.ok === true, 1500], removeStep], engine);
}

/** QA &homeyarddemo=cultivate&homeautoplay=max: buy every back-yard expansion left, one a step. */
function runYardMaxAutoplay(engine) {
  const left = Math.max(0, quoteYardExpansion(backCult, engine.pc).count || 0);
  step(Array.from({ length: left }, (_, i) => [`expand:${i + 1}`, () => growYard(engine, 'left')?.ok === true, 900]), engine);
}

/**
 * QA &homeautoplay=restore: wear the Metal Rock out through addWear (the same
 * path mining takes), show its proto, then seed and run its Restore project
 * through the street-jobs panel (items, two real work units, Hire a hand) to
 * the restored rock. =restorehold stops on the proto, =restoreaward on the award.
 */
function runRestoreAutoplay(engine) {
  const how = String(engine.param('homeautoplay'));
  let target = null;
  let jobId = '';
  let started = false;
  const say = (label) => engine.setData('homeAutoplay', label);
  const tick = () => {
    if (!scene) {
      autoplay = setTimeout(tick, 500);
      return;
    }
    if (!target) {
      target = cult.items.find((row) => row.protoClass === 'proto_metal_rock') || liveItems(cult.items).find((row) => cultivationDef(row.protoClass)?.kind === 'rock');
      if (!target) return say('error:no rock');
      setMode(engine, null);
      say('wear');
      autoplay = setTimeout(tick, 1200);
      return;
    }
    if (started && !target.depleted) {
      // Restored: the project's onDone put the rock back.
      const award = Boolean(document.querySelector('#award-screen:not([hidden])'));
      say(award ? 'award' : 'done');
      if (award && how !== 'restoreaward') autoplay = setTimeout(tick, 500);
      return;
    }
    if (!target.depleted) {
      wearItem(engine, target.id, Math.max(1, usesLeft(target, qaWear(engine))));
      say('proto');
      autoplay = setTimeout(tick, how === 'restorehold' ? 0 : 3500);
      return;
    }
    if (how === 'restorehold') return say('proto');
    jobId = restoreJobId(target);
    if (!projectApi.registered(jobId)) {
      autoplay = setTimeout(tick, 500);
      return;
    }
    if (!started) {
      started = true;
      projectApi.open(engine, jobId);
      projectApi.autoplay(engine, jobId, { hold: how === 'restoreaward' });
      say('project');
      autoplay = setTimeout(tick, 800);
      return;
    }
    say(`project:${projectApi.autoplayStage()}`);
    autoplay = setTimeout(tick, 600);
  };
  autoplay = setTimeout(tick, 900);
}

// ---------------------------------------------------------------------------
// Another player's home, for a visitor (G328, multiplayer)
// ---------------------------------------------------------------------------

/** R5 (G1313): a visit's upper floors (home-floors.js createFloorsState), each with the ground floor's styles. */
function visitorFloors(seed, ground) {
  const g = normalizeHomeDecorState(ground || {});
  const fs = createFloorsState(seed && typeof seed === 'object' ? { upper: seed.upper, links: seed.links } : {}, g);
  for (const row of fs.upper) {
    row.styles = g.styles || {};
    row.layout = 'house';
  }
  fs.pending = null;
  fs.at = 0;
  return fs;
}

/** MPVISIT: a floor of the owner's Tower as their save keeps it (the starting textures for a floor never decorated). */
function visitorTowerFloorDecor(v, floor) {
  return v.towerDecor[floor] || createHomeDecorState({
    wall: TOWER_CONFIG.START_TEXTURE_WALL,
    floor: TOWER_CONFIG.START_TEXTURE_FLOOR,
    ceiling: TOWER_CONFIG.START_TEXTURE_CEILING,
    wallSegments: TOWER_GEO.wallSegments,
    layout: 'tower',
    starterKit: true,
  });
}

/** Lane treeyard: the site's plots for a visit (plot key => plot), each normalized as the patches feature reads its slot. */
export function visitorPlots(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const [key, saved] of Object.entries(raw).slice(0, 24)) {
    if (!/^(patch|patch_dark):\d{1,2}$/.test(key)) continue;
    const plot = normalizePlot(saved);
    if (plot) out[key] = plot;
  }
  return out;
}

/** G328: the homes slice a visitor is shown, normalized as restore() does (no rock; MPVISIT: the Tower and its floors). */
export function visitorHomeState(view = {}, opts = {}) {
  const slice = view?.homes && typeof view.homes === 'object' ? view.homes : {};
  const style = ['meadow', 'firebog', 'uralia'].includes(view?.home?.style) ? view.home.style : 'meadow';
  const tower = normalizeTowerState(slice.tower || {});
  const aptStreet = view?.apartment?.street || opts?.apartmentStreet || '';
  const isBogApt = isBogApartmentStreet(aptStreet);
  const bogAptStyle = isBogApt ? resolveBogStyle(slice.apartment, view?.apartment || { lot: opts?.lot }) : (aptStreet ? false : null);
  const v = {
    // G796: the owner's house as their save holds it (systems.home.house, sent with the home);
    // a site or save from before it gives none and the house is the original their style moved to.
    // Austin 2026-12-04/05: the owner's Quarter lot's house when it is their picked house style (the site's
    // `lotHouse`, read from its own claims and the block's street JSON: neighbours-mp.js normalizeHomeView).
    house: shownHouse(view?.home?.house, view?.home?.lotHouse, style),
    // The Staff plaque: the site marks an administrator owner (Neighbours visit `owner.staff`, js/staff-plaque.js).
    staff: view?.owner?.staff === true,
    // I766, I417: whose house it is, and the site's word that a lamp is on inside (Neighbours visit `homes.lampOn`).
    owner: Math.floor(Number(view?.owner?.id) || 0),
    lampOn: slice.lampOn === true,
    tower,
    towerDecor: (Array.isArray(slice.towerDecor) ? slice.towerDecor : [])
      .slice(0, TOWER_CONFIG.MAX_FLOORS)
      .map((row) => normalizeHomeDecorState({ ...row, wallSegments: TOWER_GEO.wallSegments, layout: 'tower', starterKit: true })),
    style,
    decor: normalizeHomeDecorState({ ...(slice.decor || {}), yardDoor: true }),
    // R5 (G1313): the upper floors and the Doors joining them (Neighbours::homesSlice floors), as the
    // owner's own house reads them; none for a viewer the site keeps outside (forVisitor).
    floors: visitorFloors(slice.floors, slice.decor),
    // The owner's apartment (js/apartment.js; Neighbours::homesSlice `apartment`), for one let in.
    apartment: normalizeHomeDecorState(
      { ...(slice.apartment && typeof slice.apartment === 'object' ? slice.apartment : {}), ...apartmentDecorSeed() },
      bogAptStyle || bogAptStyle === false ? { bogStyle: bogAptStyle } : null,
    ),
    // The owner's treehouse room (js/treehouse.js; Neighbours::homesSlice `treehouse`), for a key-holder of the house or one let in.
    treehouse: normalizeHomeDecorState({ ...(slice.treehouse && typeof slice.treehouse === 'object' ? slice.treehouse : {}), ...treehouseDecorSeed() }),
    // Its balcony's bed (BALCONY_BED), or the template's 2 x 2 garden when the save holds none yet.
    aptBalcony: createBalconyState(slice.apartment?.balcony && typeof slice.apartment.balcony === 'object' ? slice.apartment.balcony : {}),
    // Froughtful Villa Bog Apartment subterranean root cellar (BOG_CELLAR_BED), kept apart from tower balconies.
    bogCellar: createBogCellarState(slice.apartment?.bogCellar && typeof slice.apartment.bogCellar === 'object' ? slice.apartment.bogCellar : {}),
    // W148: what grows in its Patches (Neighbours::liveApartments), which are yard-verbs-mp-feature's to draw and tend, as the treehouse's.
    aptPlots: visitorPlots(slice.apartment?.plots),
    aptLive: slice.apartment?.yardLive === true,
    // Lane treeyard: its treehouse's yard (TREE_YARD_BED), its garden's plots as the owner keeps them.
    treeYard: createTreeYardState(slice.treehouse?.yard && typeof slice.treehouse.yard === 'object' ? slice.treehouse.yard : {}),
    // Austin 2026-12-07: what grows in its Patches, as they stand now (Neighbours::homesSlice treehouse.plots).
    treePlots: visitorPlots(slice.treehouse?.plots),
    cult: normalizeCultivationState(slice.cult || {}),
    backCult: createBackYardState(slice.backYard || {}),
    streetStyle: STREET_STYLE_BY_KEY[slice.streetStyle]?.built ? slice.streetStyle : null,
    yardStyle: YARD_STYLE_BY_KEY[slice.yardStyle]?.built ? slice.yardStyle : null,
  };
  // #897: a Snap Frame here shows its owner's Snap (the site checks it is theirs and still public).
  stampFrameOwner([v.decor, ...(v.floors?.upper || []), v.apartment, v.treehouse, ...v.towerDecor], view?.owner?.id);
  return v;
}

/** #897: name the house's owner on each Snap Frame row of `rooms` (a visit's copies, never a save). */
export function stampFrameOwner(rooms, owner) {
  const id = Math.floor(Number(owner) || 0);
  if (id <= 0) return 0;
  let n = 0;
  for (const room of rooms) {
    for (const row of Array.isArray(room?.placed) ? room.placed : []) {
      if (row?.classTsid !== SNAP_FRAME_CLASS) continue;
      row.frameOwner = id;
      n += 1;
    }
  }
  return n;
}

/**
 * Runs fn with this module's home state swapped for the owner's (`v`), and
 * puts the player's own back before it returns, whatever fn does: the
 * builders above read the module's state, and a visit must never touch the
 * visitor's own home.
 */
function withOwnersHome(v, fn) {
  const keep = { decor, houseDecor, floors, upgradePreview, cult, backCult, streetStyle, yardStyle, stylePreview, yardPreview, scene, mode };
  try {
    decor = v.decor;
    houseDecor = v.decor;
    floors = v.floors || createFloorsState({}, v.decor);
    upgradePreview = null;
    cult = v.cult;
    backCult = v.backCult;
    streetStyle = v.streetStyle;
    yardStyle = v.yardStyle;
    stylePreview = null;
    yardPreview = null;
    scene = null;
    mode = null;
    return fn();
  } finally {
    ({ decor, houseDecor, floors, upgradePreview, cult, backCult, streetStyle, yardStyle, stylePreview, yardPreview, scene, mode } = keep);
  }
}

/** A still of a rock's first frame (mining's sheet), as spawnMineRock draws it, without its slot. */
function rockStill(PIXI, endClass) {
  const def = ROCK_CATALOG[rockClassFor(endClass)] || ROCK_CATALOG.rock_metal_1;
  const source = sourceFromUrl(`${def.worldSheet}?v=exact-rock-cells-1`);
  const spr = new PIXI.Sprite(PIXI.Texture.EMPTY);
  standOnFeet(spr);
  spr.scale.set(0.85);
  onLoaded(source, () => {
    if (!spr.destroyed) spr.texture = frameTexture(source, new PIXI.Rectangle(0, 0, def.frameWidth, def.frameHeight));
  });
  return spr;
}

/**
 * The owner's cultivations as they stand, for a visitor: every part the
 * owner's own yard draws (yardDrawParts, R5), through the same drawing:
 * rocks as stills, gardens with their crops (the garden path, detached, a
 * copy of the owner's plots), pod, mound and hive art, their resource nodes
 * (a Peat Bog, a Dirt Pile, a barnacle, Fireflies) and Patches as the
 * resource-nodes and patches features draw them, and worn-out protos.
 * Display only: the visitor's features own none of it
 * (features/neighbours-mp-feature.js answers their menus). On the home street
 * (`opts.live`) the rocks, nodes and Patches are left to
 * yard-verbs-mp-feature, which draws them as the site has them, to mine,
 * harvest and tend; so are a treehouse yard's Patches the site names
 * (#1820: `opts.livePatches`). Returns the garden targets; `opts.drawn` (an array)
 * collects each part with what was drawn for it.
 */
function drawVisitorYard(engine, st, groundY, houseX, opts = {}) {
  const { PIXI } = engine;
  const layer = engine.entityLayer;
  const targets = [];
  const now = Date.now();
  const soilKeys = soilKeyMap(st.items);
  for (const p of yardDrawParts(st.items, now)) {
    const { item, def } = p;
    const x = houseX + item.rx;
    // The balcony: each thing on its own spot's ground.
    const gy = isBalcony(st) ? balconySpotY(item.rx) : groundY;
    const depth = itemDepth(st, item);
    let shown = null;
    if (p.part === 'tower') {
      if (!opts.tower) continue;
      // MPVISIT: the owner's Tower (built: its chassis and sign; else the scaffolding).
      const built = item.endClass === TOWER_CHASSIS && opts.tower.built;
      opts.towerSpot = { box: visitorTowerView(engine, opts.tower, { x, groundY: gy, built }), built };
      shown = opts.towerSpot.box;
    } else if (p.part === 'proto') {
      shown = drawProtoBox(engine, item, x, gy, depth);
    } else if (opts.live && (p.part === 'rock' || p.part === 'node' || p.part === 'patch')) {
      // MPVISIT: the home street's rocks, nodes and Patches are yard-verbs-mp-feature's, to use on a visit.
      continue;
    } else if (p.part === 'rock') {
      shown = rockStill(PIXI, item.endClass);
      shown.x = x;
      shown.y = gy;
      shown.zIndex = 22;
      layer.addChild(shown);
    } else if (p.part === 'garden') {
      if (!engine.spawnGarden) continue;
      const garden = st.gardens[item.id] ? JSON.parse(JSON.stringify(st.gardens[item.id])) : null;
      shown = engine.spawnGarden({
        x,
        y: gy + 2,
        depth,
        gardenType: def.gardenType,
        cols: def.cols,
        rows: def.rows,
        label: def.label.replace(/^S\. |^M\. |^L\. /, ''),
        garden,
        detached: true,
        ...(isBalcony(st) ? { style: BALCONY_BED.gardenStyle } : {}),
        ...(treeYardGarden(st, item) ? (({ cols, rows, style }) => ({ cols, rows, style }))(treeYardGarden(st, item)) : {}),
        ...(bogCellarGarden(st, item) ? (({ cols, rows, style }) => ({ cols, rows, style }))(bogCellarGarden(st, item)) : {}),
      });
      if (shown) targets.push(shown);
    } else if (p.part === 'art') {
      shown = drawPodArt(engine, def, x, gy);
    } else if (p.part === 'node') {
      shown = resourceNodeStill(engine, { classTsid: p.node.classTsid, x: x + p.node.dx, y: gy + p.node.dy, key: `${item.id}:${p.node.classTsid}` });
    } else if (p.part === 'patch') {
      // The owner's plot as the site sends it (the treehouse yard's: opts.plots by soilKeyMap key), else a fresh Patch.
      const plot = opts.plots?.[soilKeys.get(item.id)?.[0]] || null;
      if (plot && opts.livePatches) continue;
      shown = plotStill(engine, { x, y: gy, classTsid: item.endClass, depth, plot });
    }
    if (Array.isArray(opts.drawn)) opts.drawn.push({ part: p.part, protoClass: item.protoClass, shown });
  }
  return targets;
}

/**
 * R5 (G1313): the Doors between floors on floor `floor` of a visit (home-floors.js doorRole): id ->
 * where it leads ({ floor, x: the other Door's room x, dir }). A Door being built leads nowhere yet.
 */
function visitorDoors(v, floor) {
  const out = new Map();
  for (const l of v.floors?.links || []) {
    if (l.floor === floor) out.set(l.up, { floor: floor + 1, x: l.downX, dir: 'up' });
    if (l.floor + 1 === floor) out.set(l.down, { floor: l.floor, x: l.upX, dir: 'down' });
  }
  return out;
}

/** R5: draws a visit floor's Doors between floors in their own art (as spawnDoorTargets), each with where it leads. */
function drawVisitorDoors(engine, floorDecorNow, stairs, floor, x0 = 0) {
  const { PIXI } = engine;
  const out = [];
  for (const item of floorDecorNow.placed) {
    const dest = stairs.get(item.id);
    if (item.classTsid !== DOOR_CLASS || !dest) continue;
    const spr = new PIXI.Sprite(textureFromUrl(doorArtUrl(item, floor)));
    anchorBottomCentre(spr, 'deco');
    dressDoorSprite(spr, item, floor);
    spr.x = x0 + item.x;
    spr.y = item.y;
    spr.zIndex = FURNITURE_Z - 1;
    engine.entityLayer.addChild(spr);
    out.push({ sprite: spr, id: item.id, dest, label: `${dest.dir === 'up' ? 'Up' : 'Down'} to the ${floorName(dest.floor)}` });
  }
  return out;
}

/**
 * #1281: a visitor's arrival x from show()'s opts.doorX, or null when none was given. Number(null)
 * and Number('') are 0, which put walk-in visitors at the house's yard end instead of by the Front
 * Door (Glitch's street door led to the inside door for everyone, inc_houses.js 868-869).
 */
export function arrivalX(value) {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

/**
 * R5 (G1313, Austin 2026-11-25: "as Glitch: key holders and let-in visitors go upstairs"): an upper
 * floor of a real player's house for a visitor, as the owner's houseFloorScene draws it: its own
 * room closed at both ends, its furniture and its Doors down (and up). Glitch's floors were one
 * location joined by Doors no verb guarded (furniture_door.js), so whoever was let in walked them.
 */
function visitorUpperFloor(shim, v, floorNo, opts = {}) {
  decor = v.floors.upper[floorNo - 1];
  const floorDecorNow = decor;
  const background = interiorBackground(shim, { upstairs: 'visit', roofWalk: floorRoofWalk(shim, floorNo), owner: v.owner || 0 });
  // #1621: every floor keeps the ground floor's deepest floor (the back yard's ground) in reach for the stage's
  // bottom fit (game.js computerGroundFit), so changing floors never changes the zoom. Glitch's house was one location.
  background.groundFitFloorY = BACK_YARD_GROUND_Y;
  // #1621 (Austin's call 2026-12-20, A): the floor fills the window no closer than the ground floor with its
  // back yard does (js/location-view.js computerStage fillWidth), so going upstairs keeps the zoom; a
  // narrower floor gets side margins.
  background.fillWidth = houseX0() + interiorWidth(v.decor);
  const width = interiorWidth(floorDecorNow);
  const furniture = renderOrder(floorDecorNow).map((item) => ({ ...item }));
  const stairs = visitorDoors(v, floorNo);
  const down = v.floors.links.find((l) => l.floor + 1 === floorNo);
  const asked = arrivalX(opts.doorX);
  const arrive = asked != null ? Math.round(asked) : down ? down.downX : Math.round(width / 2);
  return {
    width,
    height: background.worldH,
    groundY: GROUND_Y,
    background,
    platforms: background.platformsScreen,
    spawnX: Math.max(80, Math.min(width - 80, arrive)),
    floor: floorNo,
    // #1303: upper-floor fall-through rugs (Shortcut to Urth / Manhole) for visitors too.
    holes: floorHoles(floorDecorNow.placed, furnitureSize),
    populate(eng) {
      const { PIXI } = eng;
      const layers = addFurnitureLayers(eng, 0);
      setBandSlots(layers, furniture);
      const pieces = [];
      furniture.forEach((item, i) => {
        if (stairs.has(item.id)) return;
        const box = furnitureView(PIXI, item);
        box.zIndex = i;
        furnitureHolder(layers, item).addChild(box);
        pieces.push({ item, box });
      });
      const doors = withOwnersHome(v, () => drawVisitorDoors(eng, floorDecorNow, stairs, floorNo, 0));
      // #1008: the roof hatch on the top floor of the owner's flat-roofed house.
      const hatchX = houseHatchRoomX({ floor: floorNo, floors: 1 + v.floors.upper.length, decorState: floorDecorNow });
      const hatch = hatchX == null ? null : drawRoofHatch(eng, { x: hatchX, groundY: GROUND_Y, ceiling: floorDecorNow?.ceiling || '' });
      return { door: null, doors, gardens: [], pieces, hatch, roomX: 0 };
    },
  };
}

/**
 * A group hall's room (features/group-hall-social-feature.js, inventions group-hall-social): a room drawn
 * as a house room is, from the hall's decor (the site's copy, js/group-hall-social.js hallRoomDecor): its
 * walls, floor, ceiling and furniture, display only (the hall's own panel changes it). Returns the scene
 * parts for engine.enterScene and populate(engine), which draws the furniture and answers { pieces }
 * ({ item, box }, room x). The player's own home state is put back before this returns.
 */
export function hallRoomScene(engine, hallDecor = {}, { endDoors = true } = {}) {
  const room = normalizeHomeDecorState(hallDecor || {});
  const v = { ...visitorHomeState({}), decor: room };
  const shim = Object.create(engine, {
    homeContext: { value: () => ({ inHome: false, room: 'tower', owned: true, style: v.style, house: v.house, returnLabel: '', unread: 0 }) },
  });
  return withOwnersHome(v, () => {
    const background = interiorBackground(shim, {});
    const width = interiorWidth(room);
    const furniture = renderOrder(room).map((item) => ({ ...item }));
    // The way out is a house's own (spawnInteriorTargets): the room's door spec, else
    // door_asset_entry_basic on the right end wall, 84 px in (inc_homes.js door_pos).
    const house = background.room?.door || { piece: 'door_asset_entry_basic', x: width - 84, y: GROUND_Y + 18, w: 75, h: 236 };
    // Lane hallenddoors (Austin 2026-12-11: "The door exiting the hall needs set back on the wall."): each end
    // door stands in its own end wall's side wall. On the hall look's side wall (much narrower and steeper than a
    // house's, js/group-hall-style.js HALL_SIDE_WALL) the house's spot put it out on the floor: there it is the
    // house's door narrowed to that wall, its foot on that wall's floor line; on a house wallpaper's end piece,
    // the house's own spot.
    const ends = hallEndWalls(room);
    const at = (side) => {
      const d = hallEndDoorAt(side, width, ends[side]);
      return { piece: house.piece, x: d.x, y: GROUND_Y + d.dy, w: d.w, h: d.h };
    };
    const spec = at('right');
    const leftSpec = at('left');
    return {
      width,
      height: background.worldH,
      groundY: GROUND_Y,
      background,
      platforms: background.platformsScreen,
      doorX: spec.x,
      leftDoorX: leftSpec.x,
      populate(eng) {
        const { PIXI } = eng;
        const layers = addFurnitureLayers(eng, 0);
        setBandSlots(layers, furniture);
        const pieces = [];
        const views = new Map();
        furniture.forEach((item, i) => {
          const box = furnitureView(PIXI, item);
          box.zIndex = i;
          furnitureHolder(layers, item).addChild(box);
          pieces.push({ item, box });
          views.set(item.id, box);
        });
        // #1377: sync dynamic-depth pieces (standable front pieces, oblique hurdles) in Hall Rooms & Libraries too.
        const dynamicDepthItems = furniture.filter((item) => views.has(item.id) && hasDynamicFurnitureDepth(item));
        const syncDepth = (e, decorating = false) => {
          if (!dynamicDepthItems.length || !layers.back || layers.back.destroyed || !layers.front || layers.front.destroyed) return;
          if (e?.playerSeat?.()) return;
          const p = e?.player;
          const px = Number(p?.x);
          const py = Number(p?.y);
          for (const item of dynamicDepthItems) {
            const view = views.get(item.id);
            if (!view || view.destroyed) continue;
            const front = decorating
              ? furnitureDrawsInFront(item)
              : (furnitureDepthFront(item, px, py, 0, GROUND_Y) ?? furnitureDrawsInFront(item));
            const target = front ? layers.front : layers.back;
            if (view.parent !== target) target.addChild(view);
          }
        };
        syncDepth(eng, false);
        // Lane library408: the Library's reading room has no end doors (its way out is on its back wall).
        if (!endDoors) return { pieces, door: null, leftDoor: null, layers, syncDepth };
        const door = new PIXI.Sprite(textureFromUrl(pieceUrl(spec.piece, wantsHiresPieces(eng))));
        anchorBottomCentre(door, 'deco');
        door.width = spec.w;
        door.height = spec.h;
        door.x = spec.x;
        door.y = spec.y;
        door.zIndex = 8;
        // Lane hallobby (Austin 2026-12-11): the hall's lobby has a door on its left end wall too, the
        // way in from the lot building: the same door, mirrored onto that wall (lane hallenddoors: in its side wall).
        const leftDoor = new PIXI.Sprite(door.texture);
        anchorBottomCentre(leftDoor, 'deco');
        leftDoor.width = leftSpec.w;
        leftDoor.height = leftSpec.h;
        leftDoor.scale.x = -Math.abs(leftDoor.scale.x || 1);
        leftDoor.x = leftSpec.x;
        leftDoor.y = leftSpec.y;
        leftDoor.zIndex = 8;
        leftDoor.label = 'group-hall-lot-door';
        eng.entityLayer.addChild(door, leftDoor);
        return { pieces, door, leftDoor, layers, syncDepth };
      },
    };
  });
}

/**
 * G328: a real player's home street or house as they keep it, for a visitor
 * in multiplayer (features/neighbours-mp-feature.js). `view` is the site's
 * answer (groddle-afternoon-site src/Neighbours.php: the owner's homes slice
 * and home style, read from the owner's save, never the visitor's), `room`
 * 'street' or 'interior'. Returns the scene for engine.enterScene (the same
 * walk line, width and house as the owner's own scene, so both stand in the
 * same places) and `populate(engine)`, which draws what stands there and
 * returns { door, gate } spots for the caller's own targets (`gate` is the
 * signpost, its top arm Back to Ur; `opts.returnLabel` names where it leads). The visitor's
 * own home state is put back before this returns.
 */
export function visitorHomeScene(engine, view = {}, room = 'street', opts = {}) {
  const v = visitorHomeState(view, opts);
  const shim = Object.create(engine, {
    homeContext: { value: () => ({ inHome: false, room, owned: true, style: v.style, house: v.house, returnLabel: opts.returnLabel || '', unread: 0 }) },
  });
  if (room === 'apartment') {
    const bog = isBogApartmentStreet(view?.apartment?.street || opts?.apartmentStreet);
    setBogApartment(bog, BOG_APARTMENT.height);
    if (bog) {
      // The owner's Froughtful Villa Bog Apartment (js/bog-apartment.js): all 3 underground Bottletree pod layouts + open root cellar.
      return withOwnersHome({ ...v, decor: v.apartment }, () => {
        const bogStyle = resolveBogStyle(v.apartment, view?.apartment || { lot: opts?.lot });
        setActiveBogStyle(bogStyle);
        // #1375: keep migrated/switched furniture inside the active Bog pod and clear of its doorway.
        fitBogApartmentFurniture(v.apartment, bogStyle);
        // #1715: with the way out, switch and lanterns where the owner put them.
        const { bogFixtures } = v.apartment;
        const spec = bogStyleSpec(bogStyle, bogFixtures);
        const deps = bogApartmentDeps();
        const background = bogApartmentBackground(shim, v.apartment, deps, bogStyle);
        const furniture = renderOrder(v.apartment).map((item) => ({ ...item }));
        return {
          width: BOG_APARTMENT.width,
          height: background.worldH,
          groundY: spec.floorY,
          background,
          platforms: background.platformsScreen,
          walls: background.walls,
          spawnX: spec.arriveX,
          spawnYFor: (sx) => (sx === spec.arriveX ? spec.arriveY : undefined),
          floor: 0,
          bogApartment: true,
          bogStyle,
          populate(eng) {
            const { PIXI } = eng;
            const layers = addFurnitureLayers(eng, spec.x0, spec.y0);
            setBandSlots(layers, furniture);
            const pieces = [];
            furniture.forEach((item, i) => {
              const box = furnitureView(PIXI, item);
              box.zIndex = i;
              furnitureHolder(layers, item).addChild(box);
              pieces.push({ item, box });
            });
            const exit = bogApartmentDoorSprite(eng, deps, bogStyle, bogFixtures, { hideSign: v.apartment?.bogHideSign === true });
            eng.entityLayer.addChild(exit);
            eng.entityLayer.addChild(bogApartmentHoleForeground(eng, deps, bogStyle, bogFixtures));
            const gardens = drawVisitorYard(eng, v.bogCellar, BOG_CELLAR_BED.groundY, 0, { drawn: opts.drawn, plots: v.aptPlots, livePatches: v.aptLive });
            return { exit, gardens, pieces, roomX: spec.x0, roomY: spec.y0 };
          },
        };
      });
    }
    // The owner's apartment (js/apartment.js), as they keep it: display only, its door back to the hall.
    return withOwnersHome({ ...v, decor: v.apartment }, () => {
      const A = APARTMENT;
      const background = apartmentBackground(shim, v.apartment, { bog: false });
      const furniture = renderOrder(v.apartment).map((item) => ({ ...item }));
      return {
        width: A.width,
        height: background.worldH,
        groundY: A.floorY,
        background,
        platforms: background.platformsScreen,
        spawnX: A.arriveX,
        floor: 0,
        populate(eng) {
          const { PIXI } = eng;
          const layers = addFurnitureLayers(eng, A.x0);
          setBandSlots(layers, furniture);
          const pieces = [];
          furniture.forEach((item, i) => {
            const box = furnitureView(PIXI, item);
            box.zIndex = i;
            furnitureHolder(layers, item).addChild(box);
            pieces.push({ item, box });
          });
          const exit = apartmentDoorSprite(eng);
          eng.entityLayer.addChild(exit);
          // The balcony as the owner keeps it: its gardens tended by the owner or the apartment's key (neighbours-mp mayTendBalcony).
          const gardens = drawVisitorYard(eng, v.aptBalcony, BALCONY_BED.groundY, 0, { drawn: opts.drawn, plots: v.aptPlots, livePatches: v.aptLive });
          return { exit, gardens, pieces, roomX: A.x0 };
        },
      };
    });
  }
  setBogApartment(false);
  if (room === 'treehouse') {
    // The owner's treehouse (js/treehouse.js, 2026-12-06), as they keep it: display only, its door back to the
    // block's porch, its back ledge open (a fall lands under the lot: features/balcony-jump-feature.js).
    // Lane treeq: the owner's Ground treehouse (a ground quarter's lot) has its yard at floor level.
    setTreehouseGround(isGroundTreehouse(view?.treehouse?.style));
    return withOwnersHome({ ...v, decor: v.treehouse }, () => {
      const T = TREEHOUSE;
      const background = treehouseBackground(shim, v.treehouse);
      const furniture = renderOrder(v.treehouse).map((item) => ({ ...item }));
      return {
        width: T.width,
        height: background.worldH,
        groundY: GROUND_Y,
        background,
        platforms: background.platformsScreen,
        // Lane treeyard: the steps down to the yard (a visitor walks the yard too).
        walls: background.walls,
        spawnX: T.arriveX,
        spawnYFor: (sx) => (!isGroundTreehouse(view?.treehouse?.style) && Number.isFinite(sx) && sx < treehouseLedge(GROUND_Y).endX ? T.yard.floorY : GROUND_Y),
        floor: 0,
        populate(eng) {
          const { PIXI } = eng;
          const layers = addFurnitureLayers(eng, T.x0);
          setBandSlots(layers, furniture);
          const pieces = [];
          furniture.forEach((item, i) => {
            const box = furnitureView(PIXI, item);
            box.zIndex = i;
            furnitureHolder(layers, item).addChild(box);
            pieces.push({ item, box });
          });
          const exit = treehouseDoorSprite(eng);
          eng.entityLayer.addChild(exit);
          // #1060: the yard's Back Gate, a visitor's way out too (neighbours-mp-feature: back onto the porch).
          const gate = treehouseGateSprite(eng);
          eng.entityLayer.addChild(gate);
          // Lane treeyard: the yard as the owner keeps it: its garden tended with the house's key (neighbours-mp mayTendYard 'tree').
          // Austin 2026-12-07: a visitor sees its garden and Patches and what grows in them, as a house's back yard.
          // #1820: where the site says its Patches are live (Neighbours::livePlots yardLive), they and their trees
          // are yard-verbs-mp-feature's, to tend, drawn once there; a site from before that gets stills.
          const gardens = drawVisitorYard(eng, v.treeYard, treehouseYard().floorY, 0, { drawn: opts.drawn, plots: v.treePlots, livePatches: view?.homes?.treehouse?.yardLive === true });
          return { exit, gate, gardens, pieces, roomX: T.x0 };
        },
      };
    });
  }
  if (room === 'tower') {
    // MPVISIT: a floor of the owner's Tower (towerFloorScene, read-only: furniture_base's verbs are the owner's).
    // G795: the floor under construction too, with its Workbench (items/tower_expander.js: anyone may help build).
    const asked = Math.floor(Number(opts.floor) || 0);
    const construction = v.tower.built && v.tower.expanding && asked === v.tower.floors;
    const floor = construction ? v.tower.floors : Math.max(0, Math.min(Math.max(0, v.tower.floors - 1), asked));
    return withOwnersHome(v, () => {
      decor = construction ? constructionDecor() : visitorTowerFloorDecor(v, floor);
      const floorDecorNow = decor;
      // #826: the owner's built floor over this one, or a plain dark ceiling over the top floor.
      const aboveIndex = towerFloorAboveIndex(v.tower, floor);
      const towerAbove = aboveIndex >= 0 ? { index: aboveIndex, state: visitorTowerFloorDecor(v, aboveIndex), kind: 'visit' } : null;
      const background = interiorBackground(shim, construction ? { construction, towerAbove } : { towerAbove });
      const width = interiorWidth(floorDecorNow);
      const furniture = renderOrder(floorDecorNow).map((item) => ({ ...item }));
      return {
        width,
        height: background.worldH,
        groundY: GROUND_Y,
        background,
        platforms: background.platformsScreen,
        // tower_get_teleport_point (w - 150) from outside; the elevator (x 200) between floors.
        // #1063: in from the Tower's top, under the top floor's hatch. #1364: through a floor hole at the same x.
        spawnX: opts.via === 'hole' && arrivalX(opts.doorX) != null ? Math.max(80, Math.min(width - 80, Math.round(arrivalX(opts.doorX)))) : opts.via === 'roof' ? towerRoofEntryX(v.tower, { floor, width }) : opts.via === 'elevator' ? TOWER_GEO.elevatorX + 70 : TOWER_GEO.arriveX,
        floor,
        construction,
        holes: !construction && floor > 0 ? floorHoles(floorDecorNow.placed, furnitureSize) : [],
        populate(eng) {
          const { PIXI } = eng;
          const layers = addFurnitureLayers(eng, 0);
          const pieces = [];
          furniture.forEach((item, i) => {
            const box = furnitureView(PIXI, item);
            box.zIndex = i;
            furnitureHolder(layers, item).addChild(box);
            pieces.push({ item, box });
          });
          setBandSlots(layers, furniture);
          const elevator = drawTowerElevator(eng, { floor, groundY: GROUND_Y });
          const exit = floor === 0 ? drawTowerExit(eng, { doorX: TOWER_GEO.exitX, groundY: GROUND_Y }) : null;
          const workbench = construction ? drawTowerBench(eng, { groundY: GROUND_Y }) : null;
          // #1009: the top floor's roof hatch, when the owner's flat top is out of a jump's reach.
          const hatch = drawTowerHatch(eng, { tower: v.tower, floor, construction, width, groundY: GROUND_Y, ceiling: floorDecorNow?.ceiling || '' });
          return { elevator, exit, workbench, hatch, gardens: [], pieces, roomX: 0 };
        },
      };
    });
  }
  if (room === 'interior') {
    // R5 (G1313): an upper floor the owner's house has (opts.floor 1 or 2), else the ground floor.
    const asked = Math.floor(Number(opts.floor) || 0);
    const floorNo = asked > 0 && v.floors.upper[asked - 1] ? asked : 0;
    if (floorNo > 0) return withOwnersHome(v, () => visitorUpperFloor(shim, v, floorNo, opts));
    return withOwnersHome(v, () => {
      const background = interiorBackground(shim, { yard: true, upstairs: 'visit', owner: v.owner || 0 });
      const x0 = background.houseX;
      const roomW = interiorWidth(v.decor);
      const width = x0 + roomW;
      const doorX = x0 + interiorDoorX();
      const furniture = renderOrder(v.decor).map((item) => ({ ...item }));
      const stairs = visitorDoors(v, 0);
      const yard = v.backCult;
      const askedX = arrivalX(opts.doorX);
      return {
        width,
        height: background.worldH,
        groundY: GROUND_Y,
        background,
        platforms: background.platformsScreen,
        // Down a Door from upstairs: beside the Door it leads to (doorDestination's x, room x).
        spawnX: askedX != null ? Math.max(40, Math.min(width - 40, x0 + Math.round(askedX))) : doorX - 80,
        doorX,
        floor: 0,
        holes: [],
        populate(eng) {
          const { PIXI } = eng;
          // The owner's ceiling pieces hang over every visitor, as in your own house (FG_FURN).
          const layers = addFurnitureLayers(eng, x0);
          setBandSlots(layers, furniture);
          // HOMES3: each piece's box, so a sale can take it away (home-street-mp-feature).
          const pieces = [];
          furniture.forEach((item, i) => {
            if (stairs.has(item.id)) return;
            const box = furnitureView(PIXI, item);
            box.zIndex = i;
            furnitureHolder(layers, item).addChild(box);
            pieces.push({ item, box });
          });
          const doors = withOwnersHome(v, () => drawVisitorDoors(eng, v.decor, stairs, 0, x0));
          const spec = background.room?.door || { piece: 'door_asset_entry_basic', x: interiorDoorX(), y: GROUND_Y + 18, w: 75, h: 236 };
          const door = new PIXI.Sprite(textureFromUrl(pieceUrl(spec.piece, wantsHiresPieces(eng))));
          anchorBottomCentre(door, 'deco');
          door.width = spec.w;
          door.height = spec.h;
          door.x = x0 + spec.x;
          door.y = spec.y;
          door.zIndex = 8;
          eng.entityLayer.addChild(door);
          // #1008: the roof hatch, when the owner's house is flat-roofed and this is its top floor; #1081: any
          // one-floor house's (drawn with the room, before the yard).
          const hatchX = houseHatchRoomX({ floor: 0, floors: 1 + v.floors.upper.length, decorState: v.decor });
          const hatch = hatchX == null ? null : drawRoofHatch(eng, { x: x0 + hatchX, groundY: GROUND_Y, ceiling: v.decor?.ceiling || '' });
          // G1018: for a viewer who may act in it (the site's answer says so: backYardLive), its rocks, nodes
          // and Patches are yard-verbs-mp-feature's, to use, drawn once there; anyone who only looks gets stills.
          const gardens = drawVisitorYard(eng, yard, BACK_YARD_GROUND_Y, homeStreetLayout(yard).houseX, { live: view.backYardLive === true, drawn: opts.drawn });
          return { door, doors, gardens, pieces, hatch, roomX: x0 };
        },
      };
    });
  }
  return withOwnersHome(v, () => {
    // The Staff plaque: the site marked the owner (Neighbours visit `owner.staff`, js/staff-plaque.js).
    const background = streetBackground(shim, shownStreetStyle(shim), v.house, { staff: v.staff === true, owner: v.owner || null, lamp: v.lampOn });
    const layout = homeStreetLayout(v.cult);
    const st = v.cult;
    return {
      width: layout.width,
      height: STREET_WORLD_H,
      groundY: STREET_GROUND_Y,
      background,
      platforms: background.platformsScreen,
      spawnX: layout.lotLeft + 130,
      doorX: background.houseDoorX,
      // #1009: the owner's Tower's foot (its roof hatch's way out lands on its top), or null.
      towerX: towerFootX(st),
      populate(eng) {
        const { PIXI } = eng;
        const mailbox = new PIXI.Sprite(textureFromUrl('assets/sprites/mailbox/npc_mailbox_variant_mailboxRight_x1_idle_png_1354832227.webp'));
        standOnFeet(mailbox);
        // PORCH: where the owner moved it (their street's cultivation state), else the house's sign corner.
        const usual = Math.round(background.houseSignX ?? layout.houseX - 260);
        const moved = fixtureRx(st, 'mailbox', { at: { mailboxX: usual, doorway: background.houseDoorway } });
        mailbox.x = moved == null ? usual : layout.houseX + moved;
        mailbox.y = STREET_GROUND_Y;
        mailbox.zIndex = 30;
        mailbox._worldHitW = 70;
        mailbox._worldHitH = 140;
        eng.entityLayer.addChild(mailbox);
        const door = new PIXI.Graphics();
        const doorH = Math.max(150, -(background.houseDoorTop ?? -150));
        door.rect(-46, -doorH, 92, doorH).fill({ color: 0xffffff, alpha: 0.001 });
        door.x = background.houseDoorX;
        door.y = STREET_GROUND_Y;
        door.zIndex = 9;
        eng.entityLayer.addChild(door);
        // The same one signpost; its Back to Ur takes the visitor back where they came from (neighbours-mp-feature).
        const gate = makeHomeSignpost(eng);
        gate.x = signpostX(layout);
        gate.y = STREET_GROUND_Y + 2;
        gate.zIndex = 20;
        eng.entityLayer.addChild(gate);
        const yardOpts = { live: true, tower: v.tower };
        const gardens = drawVisitorYard(eng, st, STREET_GROUND_Y, layout.houseX, yardOpts);
        // G1245: the owner's Vine Radio where they stood it (features/vine-radio-feature.js draws it).
        const radioRx = fixtureRx(st, 'radio', { at: { mailboxX: usual, doorway: background.houseDoorway } });
        const radio = radioRx == null ? null : { x: layout.houseX + radioRx, y: STREET_GROUND_Y, state: radioState(st) };
        return { door, gate, mailbox, gardens, tower: yardOpts.towerSpot || null, radio };
      },
    };
  });
}

// ---------------------------------------------------------------------------
// The scene contract for game.js renderHomeScene
// ---------------------------------------------------------------------------

/** QA: ?homex= arrival point (interior x, or street x relative to the house). */
function homeX(engine) {
  const raw = engine.param('homex');
  return raw != null && raw !== '' && Number.isFinite(Number(raw)) ? Number(raw) : null;
}

/**
 * Rows saved on the home street before it grew taller stand on the old walk
 * line; move the ones there (within 40 px) down onto the new one. Pure; returns
 * how many rows moved.
 */
export function liftOldStreetRows(rows, fromGround = OLD_STREET_GROUND_Y, toGround = STREET_GROUND_Y) {
  if (!Array.isArray(rows) || fromGround === toGround) return 0;
  let moved = 0;
  for (const row of rows) {
    const y = Number(row?.y);
    if (!Number.isFinite(y) || y > fromGround + 40 || y < fromGround - 40) continue;
    row.y = Math.round(y + (toGround - fromGround));
    moved += 1;
  }
  return moved;
}

/**
 * Once per save: dropped stacks (game.js world items) and Animal Husbandry's
 * Guano / Piggy Plop piles keep a y; the rest of the street snaps to the ground.
 */
function liftOldStreetSave(engine) {
  if (savedStreetGround === STREET_GROUND_Y) return;
  const from = savedStreetGround;
  savedStreetGround = STREET_GROUND_Y;
  let moved = liftOldStreetRows(ownGroundRows(engine, HOME_STREET_TSID), from);
  const husbandry = engine.streetSlot?.('animal-husbandry', HOME_STREET_TSID);
  moved += liftOldStreetRows(husbandry?.guano, from) + liftOldStreetRows(husbandry?.plops, from);
  if (moved) engine.save?.();
}

/**
 * R57 (#728): building the home street, every stack the save keeps there and Animal Husbandry's
 * Guano and Piggy Plop piles settle onto its ground (settleStacksOntoFloor), whatever line they were
 * saved on: a later move of STREET_GROUND_Y up or down leaves none floating or buried (Glitch: a
 * stack always lay on the plat beneath it). The shared stacks are drawn the same way (game.js
 * restingStackY). Returns how many of the save's stacks moved (the piles are saved here).
 */
export function settleHomeStreetSave(engine, lines) {
  // Lane roofkeep: a Customize try is drawn, never kept: the stacks keep the house they lie on.
  if (houseTrying) return 0;
  const moved = settleStacksOntoFloor(ownGroundRows(engine, HOME_STREET_TSID), lines);
  const husbandry = engine.streetSlot?.('animal-husbandry', HOME_STREET_TSID);
  if (settleStacksOntoFloor(husbandry?.guano, lines) + settleStacksOntoFloor(husbandry?.plops, lines)) engine.save?.();
  return moved;
}

// ---------------------------------------------------------------------------
// Lane roofkeep: what lies on the house stays on it when the house changes (js/house-carry.js)
// ---------------------------------------------------------------------------

/**
 * A Customize try is on show (applyHouse): drawn only, as the window's tries are (Austin 2026-12-11).
 * The stacks keep the house they lie on until the window keeps a house (endHouseTry); Cancel moves none.
 */
let houseTrying = false;
/** The house the window opened on (its saved house), while houseTrying. */
let houseTryBase = null;
/**
 * The house the save's own stacks lie against ({ house, roof, floors }): the home street's house as it
 * stands (the Quarter lot's when it is picked), the roof top the one-floor house's room wears
 * (house-roof-top.js roofTopStyle) and the floors. Null until laid once (a save from before: they stay
 * as they lie). Online, `sharedLaid` is the same for the shared stacks, per place (carrySharedHere).
 */
let laid = null;
let sharedLaid = null;

/** The house as saved (a Customize try left out), as the home street shows it. */
function savedShownHouse(engine) {
  const ctx = engine?.homeContext?.() || {};
  const style = ctx.style || 'meadow';
  return shownHouse(houseTrying && houseTryBase ? houseTryBase : houseOf(ctx.house || style), ctx.lotHouse, style);
}

/** What the stacks should lie against now. */
function layNow(engine) {
  const h = savedShownHouse(engine);
  return { house: { chassis: h.chassis, config: { ...h.config }, facingRight: h.facingRight === true }, roof: roofTopStyle(h), floors: floorCount(floors) };
}

/** A saved `roofShared` ({ street, house }: each a roofLaid or null), checked. */
function normalizeSharedLaid(row) {
  if (!row || typeof row !== 'object') return null;
  const street = normalizeLaid(row.street);
  const house = normalizeLaid(row.house);
  return street || house ? { street, house } : null;
}

/** A saved `roofLaid`, checked (null when it is not one). */
function normalizeLaid(row) {
  if (!row || typeof row !== 'object') return null;
  const house = row.house && typeof row.house === 'object' ? houseOf(row.house) : null;
  const n = Math.floor(Number(row.floors));
  if (!house || !Number.isInteger(n) || n < 1) return null;
  return { house: { chassis: house.chassis, config: { ...house.config }, facingRight: house.facingRight === true }, roof: typeof row.roof === 'string' ? row.roof : null, floors: n };
}

/** PURE: the lines a house stands on the home street, as a key (the same lines, the same key). */
export function houseLinesKey(house) {
  return JSON.stringify(houseLines(house, 0, 0).map((l) => [l.x1, l.y1, l.x2, l.y2, l.item_perm]));
}

/**
 * PURE (lane roofkeep): where the home street's stacks `rows` on house `from`'s lines go when the house
 * becomes `to` ([{ row, x, y }], js/house-carry.js carryStacks: onto the new house's top line at the same
 * x, as Glitch's applyUpgrade nudged them). `layout` is homeStreetLayout's (the house's x, the street's width).
 */
export function carryHomeStreetRows(rows, from, to, layout) {
  const base = [{ id: 'home-ground', x1: 0, y1: STREET_GROUND_Y, x2: layout.width, y2: STREET_GROUND_Y, pc_perm: -1 }];
  return carryStacks(rows, { from: houseLines(from, layout.houseX, STREET_GROUND_Y), to: houseLines(to, layout.houseX, STREET_GROUND_Y), base });
}

/**
 * PURE: a house floor's lines (housePlatforms) as carrying reads them: `top` its roof and attic floor
 * (a one-floor house has both, an upper top floor the attic), `rest` the others, `all`. `ground`: the
 * ground floor (its back yard left of x0), `roof` its roof top's style.
 */
export function houseFloorCarryLines(state, { ground = false, roof = null, x0 = 0 } = {}) {
  const room = roomPieces(state, { floorY: INTERIOR.floorY, leftOpen: ground, above: null, roof });
  const all = housePlatforms(room, ground ? x0 : 0, (ground ? x0 : 0) + interiorWidth(state), state);
  const top = all.filter((l) => l.id === 'home-roof' || l.id === 'home-attic-floor');
  return { top, rest: all.filter((l) => !top.includes(l)), all };
}

/**
 * PURE (lane roofkeep): where the house's own stacks on its top floor's roof and attic go when the
 * one-floor house's roof top changes or a floor goes on (`from`, `to`: { roof, floors }): onto the same
 * line of the top floor (a roof stack with no roof there falls into the new top floor's attic), x kept
 * (less the back yard's width going up from the ground floor). [{ row, x, y, key }], `key` the place it
 * lies now. `rowsOf(key)`, `decorOf(floor index)`, `keyOf(floor index)`; `x0` the ground floor's x.
 */
export function carryHouseRows({ from, to, rowsOf, decorOf, keyOf, x0 = 0 }) {
  const fa = Math.max(1, Math.floor(Number(from?.floors) || 1));
  const fb = Math.max(1, Math.floor(Number(to?.floors) || 1));
  if (fb < fa || (fb === fa && (fa > 1 || (from.roof ?? null) === (to.roof ?? null)))) return [];
  const oldTop = fa - 1;
  const newTop = fb - 1;
  const a = houseFloorCarryLines(decorOf(oldTop), { ground: oldTop === 0, roof: from.roof ?? null, x0 });
  const b = houseFloorCarryLines(decorOf(newTop), { ground: newTop === 0, roof: to.roof ?? null, x0 });
  const dx = (newTop === 0 ? x0 : 0) - (oldTop === 0 ? x0 : 0);
  const key = keyOf(newTop);
  return carryStacks(rowsOf(keyOf(oldTop)), { from: a.top, to: b.top, base: a.rest, match: sameLine(b.top), land: b.all, dx, away: newTop !== oldTop }).map((m) => ({ ...m, key }));
}

/** The key a house floor's own stacks are kept under (0: the ground floor). */
function houseFloorKey(index) {
  return index > 0 ? `${HOUSE_FLOOR_DROP_PREFIX}${index}` : HOME_INTERIOR_TSID;
}

/** Sets carried house rows where they go, moving a row to its new floor's place; returns how many moved. */
function moveHouseRows(engine, moves) {
  const places = ownGroundState(engine)?.streets;
  let n = 0;
  for (const { row, x, y, key } of moves) {
    const was = String(row.streetTsid || '');
    if (key && was && key !== was && places) {
      const fromRows = places[was];
      const at = Array.isArray(fromRows) ? fromRows.indexOf(row) : -1;
      if (at >= 0) fromRows.splice(at, 1);
      if (Array.isArray(fromRows) && !fromRows.length) delete places[was];
      row.streetTsid = key;
      (places[key] ||= []).push(row);
      delete row.on;
    }
    if (row.x !== x || row.y !== y || key !== was) n += 1;
    row.x = x;
    row.y = y;
  }
  return n;
}

/**
 * Lane roofkeep: once the house kept is not the one the save's stacks lie against (a style kept in
 * Customize, your Quarter lot's house picked or gone, a floor built), each stack on the old house's
 * roof (and indoors its attic) goes onto the new one's (js/house-carry.js). Never during a Customize try.
 * Returns how many moved (saved).
 */
export function layHomeStacks(engine) {
  if (houseTrying || !engine || !ownGroundState(engine) || engine.homeContext?.()?.owned !== true) return 0;
  const now = layNow(engine);
  const was = laid;
  laid = now;
  // Online the shared stacks lay where the save's own did until their place is carried (carrySharedHere).
  if (!sharedLaid && engine.mode === 'multiplayer') sharedLaid = { street: was || now, house: was || now };
  if (!was) {
    engine.save?.();
    return 0;
  }
  let moved = 0;
  if (houseLinesKey(was.house) !== houseLinesKey(now.house)) {
    const husbandry = engine.streetSlot?.('animal-husbandry', HOME_STREET_TSID);
    const rows = [...ownGroundRows(engine, HOME_STREET_TSID), ...(husbandry?.guano || []), ...(husbandry?.plops || [])];
    moved += applyCarry(carryHomeStreetRows(rows, was.house, now.house, homeStreetLayout(cult)));
  }
  moved += moveHouseRows(engine, carryHouseRows({
    from: was,
    to: now,
    rowsOf: (key) => ownGroundRows(engine, key),
    decorOf: (i) => (i > 0 ? houseFloorDecor(i) : houseDecor),
    keyOf: houseFloorKey,
    x0: savedHouseX ?? houseX0(),
  }));
  if (JSON.stringify(was) !== JSON.stringify(now)) engine.save?.();
  if (moved) {
    engine.droppedItemsChanged?.();
    engine.setData?.('homeRoofCarried', String(moved));
  }
  return moved;
}

/**
 * Lane roofkeep, online: the shared stacks (the server's) where you stand at your own home lie against
 * `sharedLaid` for that place (the home street, or the house's top floor). Once the house kept is another,
 * the ones on the old house go where the save's own went (drops-mp-feature carrySharedStacks, the server's
 * drops_carry.go), and the place is laid when the server says they moved. A floor built carries the old top
 * floor's stacks up from that floor only (standing on it is where they are known). Returns true when sent.
 */
function carrySharedHere(engine) {
  if (engine?.mode !== 'multiplayer' || houseTrying || !laid) return false;
  const now = layNow(engine);
  if (!sharedLaid) return false;
  const origin = engine.query?.('homeDropOrigin', engine);
  if (!origin?.own) return false;
  const floor = houseFloorHere();
  const place = engine.streetTsid === HOME_STREET_TSID ? 'street' : floor != null ? 'house' : null;
  const was = place ? sharedLaid[place] || laid : null;
  if (!was) return false;
  const lay = () => {
    sharedLaid = { ...sharedLaid, [place]: now };
    engine.save?.();
  };
  let moves = [];
  if (place === 'street') {
    if (houseLinesKey(was.house) === houseLinesKey(now.house)) return lay(), false;
    moves = carryHomeStreetRows(sharedGroundStacks(engine, HOME_STREET_TSID), was.house, now.house, homeStreetLayout(cult));
  } else {
    // The old top floor's stacks are known only standing on it: on any other floor, they wait.
    const oldTop = Math.max(1, was.floors) - 1;
    const same = was.floors === now.floors && (was.floors > 1 || was.roof === now.roof);
    if (same) return lay(), false;
    if (floor !== oldTop) return false;
    const key = houseFloorKey(floor);
    moves = carryHouseRows({
      from: was,
      to: now,
      rowsOf: (k) => (k === key ? sharedGroundStacks(engine, engine.dropTsid || key) : []),
      decorOf: (i) => (i > 0 ? houseFloorDecor(i) : houseDecor),
      keyOf: houseFloorKey,
      x0: roomX0(),
    }).map((m) => ({ ...m, to: m.key === key ? null : `HOUSE_${origin.owner}_${Math.max(1, now.floors) - 1}` }));
  }
  if (!moves.length) return lay(), false;
  const sent = engine.query?.('carrySharedStacks', moves.map((m) => ({ id: m.row.id, x: m.x, y: m.y, to: m.to || null })), (settled) => {
    if (settled) lay();
  }, engine);
  return sent === true;
}

/**
 * Lane roofkeep: during a Customize try, where a stack on the saved house's lines shows on the house
 * tried ({ x, y }), or null (it shows where it lies). Nothing is kept.
 */
function triedStackSpot(engine, stack) {
  if (!houseTrying || engine?.streetTsid !== HOME_STREET_TSID || !laid || !stack) return null;
  const [m] = carryHomeStreetRows([stack], laid.house, shownOwnHouse(engine), homeStreetLayout(cult));
  return m ? { x: m.x, y: m.y } : null;
}

function towerFloorScene(engine, floor) {
  const construction = towerApi.isConstructionFloor(floor);
  decor = construction ? constructionDecor() : towerFloorDecor(floor);
  // #826: the built floor over this one, or a plain dark ceiling over the top floor.
  const aboveIndex = towerFloorAboveIndex(towerApi.state(), floor);
  const towerAbove = aboveIndex >= 0 ? { index: aboveIndex, state: towerShotDecor(aboveIndex), kind: 'own' } : null;
  const background = interiorBackground(engine, { construction, towerAbove });
  const width = interiorWidth(decor);
  const via = towerApi.takeFloorArrival();
  const arriveX = floorArrivalX;
  floorArrivalX = null;
  return {
    width,
    groundY: GROUND_Y,
    background,
    spawnFor(opts = {}) {
      if (opts.arrive === 'exact' && Number.isFinite(opts.spawnX)) return Math.max(80, Math.min(width - 80, opts.spawnX));
      if (Number.isFinite(arriveX)) return Math.max(80, Math.min(width - 80, arriveX));
      // #1063: in from the Tower's top, under the top floor's hatch.
      if (via === 'roof') return towerRoofEntryX(towerApi.state(), { floor, width });
      if (homeX(engine) != null) return homeX(engine);
      // tower_get_teleport_point (w - 150) from outside; the elevator connect (x 200) between floors.
      if (via === 'door' || (!via && floor === 0)) return TOWER_GEO.arriveX;
      return TOWER_GEO.elevatorX + 70;
    },
    spawnTargets() {
      scene = { room: 'interior', tower: floor, construction, background, furnitureLayer: null, furnitureFrontLayer: null, ghost: null, markers: null };
      towerApi.spawnFloor(engine, { width, groundY: GROUND_Y, doorX: TOWER_GEO.exitX, ceiling: decor?.ceiling || '' });
      return {};
    },
    enter() {
      const layers = addFurnitureLayers(engine);
      scene.furnitureLayer = layers.back;
      scene.furnitureFrontLayer = layers.front;
      // tower_build_expansion: the bare tower base (home_tower.swf) until the floor is built.
      if (construction && mode === 'decorate') mode = null;
      renderFurniture(engine);
      afterEnter(engine);
    },
  };
}

/**
 * An upper house floor (G153): its own room like a Tower floor, closed at
 * both ends (homes_get_floor_config: only the ground floor opens onto the
 * yard), no front door, its Doors the way down (and up).
 */
function houseFloorScene(engine, index) {
  decor = houseFloorDecor(index);
  const background = interiorBackground(engine, { upstairs: 'own', roofWalk: floorRoofWalk(engine, index) });
  // #1621: every floor keeps the ground floor's deepest floor (the back yard's ground) in reach for the stage's
  // bottom fit (game.js computerGroundFit), so changing floors never changes the zoom. Glitch's house was one location.
  background.groundFitFloorY = BACK_YARD_GROUND_Y;
  // #1621 (Austin's call 2026-12-20, A): no closer than the ground floor with its back yard (fillWidth).
  background.fillWidth = houseX0() + interiorWidth(houseDecor);
  const width = interiorWidth(decor);
  const arriveX = floorArrivalX;
  floorArrivalX = null;
  return {
    width,
    groundY: GROUND_Y,
    background,
    spawnFor(opts = {}) {
      if (opts.arrive === 'exact' && Number.isFinite(opts.spawnX)) return Math.max(80, Math.min(width - 80, opts.spawnX));
      if (Number.isFinite(arriveX)) return arriveX;
      if (homeX(engine) != null) return homeX(engine);
      const down = floors.links.find((l) => l.floor + 1 === index);
      return down ? down.downX : Math.round(width / 2);
    },
    spawnTargets() {
      scene = { room: 'interior', houseFloor: index, background, furnitureLayer: null, furnitureFrontLayer: null, ghost: null, markers: null };
      lastWallX = null;
      spawnDoorTargets(engine);
      return {};
    },
    enter() {
      const layers = addFurnitureLayers(engine);
      scene.furnitureLayer = layers.back;
      scene.furnitureFrontLayer = layers.front;
      renderFurniture(engine);
      afterEnter(engine);
    },
  };
}

// ---------------------------------------------------------------------------
// Your apartment (js/apartment.js; Austin 2026-11-30)
// ---------------------------------------------------------------------------

/**
 * #1044: the balcony's back pieces, back to front (zIndex in apartmentBackground's `back`): the sky, the
 * clock's stars, the far mountains, the meteors, the forest and pines, the tower's wall. The forest's
 * and the pines' depth for the clock's tint (farLayerTint: 1 the furthest, as the mountains).
 */
const APT_SKY_Z = Object.freeze({ sky: -100, stars: -99.5, mountains: -99, meteors: -98.5, forest: -98, wall: -97 });
const APT_FOREST_DEPTH = 0.6;
const APT_PINE_DEPTH = 0.35;

/**
 * #1044 (lane treehome1206): the treehouse's back pieces, back to front (zIndex in treehouseBackground's
 * `back`): the sky, the clock's stars, the deep forest and its rows of pines (each row and the haze veil
 * before it a step nearer), the meteors, the tall pines, the trunk. Depths for the clock's tint
 * (farLayerTint: 1 the furthest): the rows from 1 to the tall pines', the trunk nearest.
 */
const TREE_SKY_Z = Object.freeze({ sky: -100, stars: -99.5, forest: -99, meteors: -98.6, trees: -98, trunk: -97 });
const TREE_PINE_DEPTH = 0.35;
const TREE_TRUNK_DEPTH = 0.2;

/**
 * The apartment's backdrop, for you or a visitor (js/apartment.js APARTMENT): behind the balcony the
 * sky, a far mountain and the pines (guessed, as the 2011 render shows them), over them Tiny Speck's
 * apartment_room, the whole Apt Suite at its stage size. Its lines: the walk line across the whole
 * place, the ceiling over the room (shellLines), and `state`'s furniture plats in room x (from x0).
 * `room` is the house room the decor's geometry is laid out in (roomPieces), never drawn: the art
 * paints the apartment's own walls and floor, and keeps `walkLeft` / `walkRight` (keepInsideWalls).
 */
function apartmentBackground(engine, state, { bog = false } = {}) {
  const { PIXI } = engine;
  const A = APARTMENT;
  const B = bog ? A.bog : null;
  const root = new PIXI.Container();
  root.sortableChildren = true;
  const back = new PIXI.Container();
  back.zIndex = -10;
  // #1044: the clock sky's stars and meteors stand among these pieces, by zIndex (APT_SKY_Z).
  back.sortableChildren = true;
  // The render's sky lightens toward the hills: bands from its blue to the pale horizon, no hard edge.
  const sky = new PIXI.Graphics();
  sky.zIndex = APT_SKY_Z.sky;
  sky.label = 'apartment-sky';
  // #854: the sky reaches out over the open air past the balcony and down past the room's bottom.
  const skyX0 = Math.min(A.sky.x0, A.air.left - 120);
  const skyY1 = Math.max(A.sky.y1, A.height + A.air.depth + 200);
  const dayTop = B ? B.skyTop : A.sky.top;
  const dayBottom = B ? B.skyBottom : A.sky.bottom;
  // #1044: the clock's look (three stops) over the same span, or the render's own two colours by day.
  const paintSky = (look) => {
    sky.clear();
    const bands = look
      ? skyBands(0, 0, A.sky.y0, A.mountain.y).map((band, i, all) => ({ ...band, color: gradientColourAt(look.stops, look.at, all.length > 1 ? i / (all.length - 1) : 0) }))
      : skyBands(dayTop, dayBottom, A.sky.y0, A.mountain.y);
    for (const band of bands) sky.rect(skyX0, band.y, A.sky.x1 - skyX0, band.h).fill(band.color);
    sky.rect(skyX0, A.mountain.y, A.sky.x1 - skyX0, skyY1 - A.mountain.y).fill(look ? look.stops[2] : dayBottom);
  };
  paintSky(null);
  back.addChild(sky);
  // #1044: the far pieces the clock's look tints by depth (farLayerTint), each with its own colour.
  const far = [];
  if (B) {
    for (const H of B.hills) {
      const hill = decoSprite(PIXI, { s: H.sprite, w: H.w, h: H.h, scale: 1 }, H.x, H.y);
      hill.zIndex = APT_SKY_Z.mountains;
      far.push({ depth: 1, apply: (t) => { hill.tint = t; } });
      back.addChild(hill);
    }
  } else {
    // blur_mountain_01 is a black silhouette the streets recolour (their layer matrix); here one small
    // matrix makes it the render's blue-grey mountain (its alpha kept; offsets in 0..1, as street-render.js).
    const mountain = (P) => {
      const hill = decoSprite(PIXI, { s: P.sprite, w: P.w, h: P.h, scale: 1 }, P.x, P.y);
      hill.zIndex = APT_SKY_Z.mountains;
      if (PIXI.ColorMatrixFilter) {
        const f = new PIXI.ColorMatrixFilter();
        const recolour = (color) => {
          const c = (shift) => ((color >> shift) & 0xff) / 255;
          f.matrix = [0, 0, 0, 0, c(16), 0, 0, 0, 0, c(8), 0, 0, 0, 0, c(0), 0, 0, 0, 1, 0];
        };
        recolour(P.color);
        hill.filters = [f];
        // The matrix sets the colour outright (a sprite tint would not show): the tint goes into it.
        far.push({ depth: 1, apply: (t) => recolour(multiplyColour(P.color, t)) });
      } else {
        far.push({ depth: 1, apply: (t) => { hill.tint = t; } });
      }
      back.addChild(hill);
    };
    mountain(A.mountain);
    // #854: the far mountain carried on over the open air, the same recolour.
    mountain(A.airMountain);
  }
  // #854: under the pines/bog trees the ground runs on far below, so a fall past the balcony drops toward the treetops.
  const forest = new PIXI.Graphics();
  forest.rect(skyX0, 538, A.sky.x1 - skyX0, skyY1 - 538).fill(B ? B.forestDeep : A.air.forestDeep);
  forest.label = 'apartment-air-forest';
  forest.zIndex = APT_SKY_Z.forest;
  far.push({ depth: APT_FOREST_DEPTH, apply: (t) => { forest.tint = t; } });
  back.addChild(forest);
  const tinted = (spr, base, depth) => {
    spr.zIndex = APT_SKY_Z.forest;
    far.push({ depth, apply: (t) => { spr.tint = multiplyColour(base, t); } });
    back.addChild(spr);
  };
  // Rows of the same trees further down, each a little darker, so the horizon falls away below you.
  A.air.pineRows.forEach((row, i) => {
    for (let x = skyX0 + (i % 2 ? 190 : 0); x < A.sky.x1 + 230; x += 380) {
      tinted(decoSprite(PIXI, { s: B ? B.rowSprite : 'forestShape_pine', w: B ? 320 : 460, h: B ? 220 : 190, scale: 1, tint: row.tint }, x, row.y), row.tint, APT_FOREST_DEPTH);
    }
  });
  for (const P of (B ? B.trees : [...A.airPines, ...A.pines])) tinted(decoSprite(PIXI, { s: P.sprite, w: P.w, h: P.h, scale: 1 }, P.x, P.y), 0xffffff, APT_PINE_DEPTH);
  // #1044 (ours, inventions day-night-skies): the balcony's sky follows the clock as a back yard's
  // does, seen from the balcony or the room: the stars over the sky, meteors in front of the far
  // mountains and behind the pines, the pieces tinted by depth. The room itself stays indoors
  // (homePlace 'balcony': js/sky-clock.js homePlaceAt, the room from houseX on).
  const clockSky = clockSkyView(PIXI, back, {
    starZ: APT_SKY_Z.stars,
    meteorZ: APT_SKY_Z.meteors,
    paint: paintSky,
    tint: (look) => {
      for (const piece of far) piece.apply(look ? farLayerTint(look.art, piece.depth) : 0xffffff);
    },
  });
  // Past the art: the tower's own timber dark over the room (the floor above), at its right and under it.
  // #1311: start over the outer stone wall (A.wallLeft 572), not x0 (600), so no sky notch peeks above the doorway.
  const outside = new PIXI.Graphics();
  outside.rect(A.wallLeft, A.sky.y0, A.width + 700 - A.wallLeft, A.artTop + 2 - A.sky.y0).fill(HOME_OUTSIDE_FILL);
  outside.rect(A.width - 2, A.sky.y0, 700, A.height + 400 - A.sky.y0).fill(HOME_OUTSIDE_FILL);
  // #854: under the room the tower/bottletree wall drops away out of sight (from the balcony's stone end).
  outside.rect(0, A.height - 2, A.width + 700, A.air.depth + 400).fill(B ? B.wall : A.air.wall);
  for (let y = A.height + 60; y < A.height + A.air.depth + 300; y += 90) outside.rect(0, y, A.width + 700, 6).fill(B ? B.wallDark : A.air.wallDark);
  outside.label = 'apartment-tower-wall';
  outside.zIndex = APT_SKY_Z.wall;
  back.addChild(outside);
  root.addChild(back);
  const art = new PIXI.Sprite(textureFromUrl(decoUrl(A.art)));
  const fit = () => {
    if (art.destroyed) return;
    art.width = A.artW;
    art.height = A.artH;
  };
  fit();
  if (art.texture?.source && !isLoaded(art.texture.source)) onLoaded(art.texture.source, fit);
  art.x = 0;
  art.y = A.artTop;
  art.zIndex = 0;
  art.label = 'apartment-room';
  root.addChild(art);
  // Past its right edge (the camera's rail clearance looks there): the art's own last columns drawn on,
  // the side wall and floor running out of sight, not a dark strip.
  const edge = new PIXI.Sprite(PIXI.Texture.EMPTY);
  edge.label = 'apartment-room-edge';
  edge.x = A.width - 1;
  edge.y = A.artTop;
  edge.zIndex = 0;
  const stretch = () => {
    const src = art.texture?.source;
    if (edge.destroyed || !src?.width || !src?.height || !PIXI.Rectangle) return;
    const col = src.width / A.artW;
    edge.texture = new PIXI.Texture({ source: src, frame: new PIXI.Rectangle(src.width - 3 * col, 0, 2 * col, src.height) });
    edge.width = A.edgeW;
    edge.height = A.artH;
  };
  if (art.texture?.source && isLoaded(art.texture.source)) stretch();
  else if (art.texture?.source) onLoaded(art.texture.source, stretch);
  root.addChild(edge);
  // The room from segments over the art (js/apartment-style.js, #854), and the marks Decorate draws (drawStampMarks).
  const house = new PIXI.Container();
  house.x = A.x0;
  house.zIndex = 1;
  const shell = new PIXI.Container();
  const marks = new PIXI.Graphics();
  house.addChild(shell, marks);
  root.addChild(house);
  root.art = art;
  root.edge = edge;
  const room = drawApartmentRoom(engine, root, shell, state);
  root.room = room;
  root.shell = shell;
  root.marks = marks;
  root.house = house;
  root.houseX = A.x0;
  // #1311: align the outdoor/indoor edge with the outer stone wall (572) and mask around the balcony doorway
  // arch & step so neither is sliced vertically at x=600 at dusk/night.
  root.outsideX = A.wallLeft;
  // #1044: the balcony is out of doors, the room from outsideX on indoors (js/sky-clock.js HOME_PLACES).
  root.homePlace = 'balcony';
  root.homeInterior = true;
  // Homes at night (js/home-night.js homeNightScope): room interior bounded by apartmentInsidePoly (no vertical
  // slice through the open balcony door or stone step, and stopping at roomTop/roomBottom so the exterior
  // tower wall above the ceiling and below the floor cross-section beam stays outdoor night).
  root.nightInside = { area: { l: A.wallLeft, t: A.roomTop, b: A.roomBottom }, polys: [apartmentInsidePoly()] };
  root.skyGradient = { top: hex6(A.sky.top), bottom: hex6(A.sky.bottom), ownStars: false };
  root.setSkyLook = (look) => {
    const changed = clockSky.setSkyLook(look);
    if (shell.greenhouseSky) paintGreenhouseCeilingSky(shell.greenhouseSky.graphics, shell.greenhouseSky.rect, look);
    return changed;
  };
  root.skyLookNow = clockSky.skyLookNow;
  root.meteorLayer = clockSky.meteorLayer;
  // The scene is drawn in world px (no parallax): only the stars and meteors follow the view.
  root.updateParallax = (camX, camY, vpW, vpH, skyH = vpH) => clockSky.place(camX, camY, vpW, skyH);
  root.skyTop = HOME_OUTSIDE_SKY;
  // #854: the open air (js/apartment.js APARTMENT.air): below the room and left of it, where the
  // camera looks only once you are out on the ledge or past it (game.js cameraTargetForPlayer).
  // The camera asks cameraLeftFor every frame: out there it may look left into the air and down past
  // the room (sourceWorldH unset: the scene's bottom is worldH); on the balcony and in the room the
  // view and its bottom are the room's own (sourceWorldH, location-view.js sceneViewCap, sceneBottomLine).
  root.worldH = A.height + A.air.depth;
  root.worldLeft = A.air.left;
  let out = false;
  root.cameraLeftFor = (p) => {
    out = apartmentOutside(p);
    return apartmentCameraLeft(p);
  };
  Object.defineProperty(root, 'sourceWorldH', { get: () => (out ? undefined : A.height), configurable: true });
  root.phoneMinViewW = PHONE_HOME_MIN_VIEW_W;
  root.platformsScreen = [
    // The balcony's floor lies in its bed and across the grey stone landing, stepping gently onto the room's flagstones.
    ...apartmentFloorLines(A.floorY),
    // #854: the top of the balcony's wall, a ledge to jump onto (and walk off).
    ...apartmentLedgeLines(),
    ...shellLines({ ceilingY: INTERIOR.ceilingY }, A.x0, A.width),
    ...furniturePlatforms(state, A.x0),
  ];
  // #1271: its walls for owner and guest alike (keepInsideWalls is the owner's own room only), plus #1346 furniture barriers.
  root.barriers = [...apartmentWalls(), ...furnitureBarriers(state, A.x0, A.floorY)];
  // A new swatch, or a swatch's preview (HandOfDecorator startPreviewingSwatch), redraws the room's pieces.
  root.redraw = (preview = null) => {
    if (shell.destroyed) return false;
    root.room = drawApartmentRoom(engine, root, shell, preview || state);
    drawStampMarks(engine);
    return true;
  };
  root.apartment = true;
  return root;
}

/**
 * One piece of the apartment's room (apartment-style.js apartmentRoom): an Apt Suite piece cut from the
 * art, or a house piece in strips, each part of it stretched onto the art's band.
 */
function apartmentPieceView(engine, row, hires) {
  const { PIXI } = engine;
  const tex = textureFromUrl(row.apt ? aptPieceUrl(row.piece, hires) : pieceUrl(row.piece, hires));
  const holder = new PIXI.Container();
  const greenhouse = !row.apt && isGreenhouseCeiling(row.piece) && greenhouseGlassEnabled(engine);
  const cacheKey = greenhouse ? `${row.piece}:${hires ? '3x' : '2x'}` : '';
  for (const strip of row.strips) {
    const whole = strip.sy0 === 0 && strip.sy1 === 1;
    const makeTex = (base) => (whole ? base : frameTexture(base, new PIXI.Rectangle(0, row.srcH * strip.sy0, row.srcW, row.srcH * (strip.sy1 - strip.sy0))));
    const spr = new PIXI.Sprite(makeTex(tex));
    if (greenhouse) {
      const applyCutout = () => {
        if (spr.destroyed) return;
        const cut = greenhouseRafterTexture(PIXI, tex, cacheKey);
        if (cut && cut !== tex) {
          spr.texture = makeTex(cut);
          spr.width = row.w;
          spr.height = strip.h;
          if (row.flip) spr.scale.x = -Math.abs(spr.scale.x);
        }
      };
      if (isLoaded(tex)) applyCutout();
      else onLoaded(tex, applyCutout);
    }
    spr.width = row.w;
    spr.height = strip.h;
    if (row.flip) spr.scale.x *= -1;
    spr.x = row.flip ? row.x + row.w : row.x;
    spr.y = strip.y;
    holder.addChild(spr);
  }
  return holder;
}

/**
 * The apartment's room for `state` into `shell` (room x): its pieces, the door to the balcony and its
 * step drawn again over them (the art's own pixels, APT_DOOR), and past a papered right end wall the
 * tower's timber dark instead of the art's plaster running on. The room's stamping targets lie on the
 * art's bands; its walking limits are the apartment's (keepInsideWalls).
 */
function drawApartmentRoom(engine, root, shell, state) {
  const { PIXI } = engine;
  const A = APARTMENT;
  shell.removeChildren().forEach((child) => child.destroy({ children: true }));
  const aroom = apartmentRoom(state);
  const hires = wantsHiresPieces(engine);
  const ghAptTiles = greenhouseGlassEnabled(engine)
    ? aroom.pieces.filter((row) => !row.apt && row.target === 'ceiling' && isGreenhouseCeiling(row.piece))
    : [];
  shell.greenhouseSky = null;
  if (ghAptTiles.length) {
    const x0g = Math.min(...ghAptTiles.map((r) => r.x));
    const y0g = Math.min(...ghAptTiles.map((r) => r.y));
    const x1g = Math.max(...ghAptTiles.map((r) => r.x + r.w));
    const y1g = Math.max(...ghAptTiles.map((r) => r.y + r.h));
    const ghRect = { x: x0g, y: y0g, w: x1g - x0g, h: y1g - y0g };
    const ghSky = new PIXI.Graphics();
    ghSky.label = 'greenhouse-ceiling-sky';
    ghSky.eventMode = 'none';
    paintGreenhouseCeilingSky(ghSky, ghRect, root.skyLookNow?.() || null);
    shell.addChild(ghSky);
    shell.greenhouseSky = { graphics: ghSky, rect: ghRect };
  }
  for (const row of aroom.pieces) {
    const view = apartmentPieceView(engine, row, hires);
    if (row.segment === 0 && !row.apt && (row.layer === 'wall' || row.layer === 'shadow')) {
      // #1350: clip custom left end wall and shadow above the open doorway threshold so no baseboard juts onto the floor.
      const clipWrap = new PIXI.Container();
      const clipMask = new PIXI.Graphics().poly(APT_LEFT_WALL_CLIP).fill(0xffffff);
      clipWrap.addChild(view, clipMask);
      clipWrap.mask = clipMask;
      shell.addChild(clipWrap);
    } else {
      shell.addChild(view);
    }
  }
  const D = APT_DOOR;
  const door = new PIXI.Sprite(PIXI.Texture.EMPTY);
  door.label = 'apartment-balcony-door';
  door.x = D.src.x - APT_ROOM.x0;
  door.y = D.src.y + A.artTop;
  const cut = () => {
    const src = root.art?.texture?.source;
    if (door.destroyed || !src?.width || !PIXI.Rectangle) return;
    const k = src.width / A.artW;
    door.texture = new PIXI.Texture({ source: src, frame: new PIXI.Rectangle(D.src.x * k, D.src.y * k, D.src.w * k, D.src.h * k) });
    door.width = D.src.w;
    door.height = D.src.h;
  };
  const artSrc = root.art?.texture?.source;
  if (artSrc && isLoaded(artSrc)) cut();
  else if (artSrc) onLoaded(artSrc, cut);
  const doorMask = new PIXI.Graphics().poly(D.poly.map((v, i) => (i % 2 ? v : v - APT_ROOM.x0))).fill(0xffffff);
  door.mask = doorMask;
  shell.addChild(door, doorMask);
  if (aroom.rightClosed) {
    const past = new PIXI.Graphics();
    past.rect(aroom.width, A.sky.y0, A.width - APT_ROOM.x0 - aroom.width + A.edgeW + 400, A.height + 400 - A.sky.y0).fill(HOME_OUTSIDE_FILL);
    shell.addChild(past);
  }
  // #1315 (I484) & #1342 (I495): mount the bare ceiling bulb, swagged wire, and wall switch overlay
  // UNLESS the owner has purchased Electrical Work and removed the stock fixture (`bareBulbHidden: true`),
  // in which case we also overlay the clean plaster/beam patch over any unpainted stock Apt Suite areas
  // so the baked bulb, swagged wire, and wall switch vanish completely.
  if (state?.bareBulbHidden === true) {
    const lp = A.lightPatch;
    const stockRects = [];
    const aptCeilOn = isAptTexture('ceiling', state?.ceiling || APT_STYLE.ceiling);
    if (aptCeilOn) stockRects.push(aroom.ceiling);
    const nSeg = aroom.walls.length;
    const wallKeys = Array.isArray(state?.walls) && state.walls.length === nSeg
      ? state.walls
      : Array(nSeg).fill(state?.wall || APT_STYLE.wall);
    for (let i = 0; i < nSeg; i += 1) {
      if (isAptTexture('wall', wallKeys[i])) stockRects.push(aroom.walls[i]);
    }
    if (stockRects.length && lp) {
      const patch = new PIXI.Sprite(textureFromUrl(aptPieceUrl(lp.piece, hires)));
      patch.label = 'apartment-light-patch';
      patch.eventMode = 'none';
      patch.x = lp.x - APT_ROOM.x0;
      patch.y = lp.y + A.artTop;
      const fitPatch = () => {
        if (patch.destroyed) return;
        patch.width = lp.w;
        patch.height = lp.h;
      };
      fitPatch();
      if (patch.texture?.source && !isLoaded(patch.texture.source)) onLoaded(patch.texture.source, fitPatch);
      const patchMask = new PIXI.Graphics();
      for (const r of stockRects) patchMask.rect(r.x, r.y, r.w, r.h);
      patchMask.fill(0xffffff);
      patch.mask = patchMask;
      shell.addChild(patch, patchMask);
    }
    root.bulbOn = false;
    root.bulbLevel = 0;
    root.bulbBox = null;
    root.switchOffSpr = null;
    root.syncBulb = () => {};
    engine.setData?.('homeAptBulb', 'hidden');
  } else {
    const fx = A.lightFixture;
    const fixture = new PIXI.Sprite(textureFromUrl(aptPieceUrl(fx.piece, hires)));
    fixture.label = 'apartment-light-fixture';
    fixture.eventMode = 'none';
    fixture.x = fx.x - APT_ROOM.x0;
    fixture.y = fx.y + A.artTop;
    const fitFixture = () => {
      if (fixture.destroyed) return;
      fixture.width = fx.w;
      fixture.height = fx.h;
    };
    fitFixture();
    if (fixture.texture?.source && !isLoaded(fixture.texture.source)) onLoaded(fixture.texture.source, fitFixture);
    shell.addChild(fixture);
    mountApartmentBulb(engine, root, shell, state?.bulb, hires);
  }
  if (root.edge) root.edge.visible = !aroom.rightClosed;
  root.aptRoom = aroom;
  engine.setData?.('homeAptStyle', aroom.summary);
  return {
    ...roomPieces(state, { floorY: INTERIOR.floorY }),
    pieces: [],
    walls: aroom.walls,
    floor: aroom.floor,
    ceiling: aroom.ceiling,
    walkLeft: A.walkLeft - A.x0,
    walkRight: A.walkRight - A.x0,
    apartment: true,
  };
}

/**
 * #1315 (I484): the apartment's bare ceiling lightbulb emitter and glow sprite, mounted in `shell`
 * at (APARTMENT.bulb.x - APT_ROOM.x0, APARTMENT.bulb.y) so both owner and visitor scenes show the
 * same warm ceiling light when switched on and dark/off when flipped off.
 */
function mountApartmentBulb(engine, root, shell, initial = true, hires = false) {
  const { PIXI } = engine;
  const A = APARTMENT;
  const bx = A.bulb.x - APT_ROOM.x0;
  const by = A.bulb.y;
  const box = new PIXI.Container();
  box.label = 'apartment-bulb-light';
  box.eventMode = 'none';
  box.x = bx;
  box.y = by;
  const halo = new PIXI.Graphics();
  halo.circle(0, 0, 26).fill({ color: 0xffe49a, alpha: 0.28 });
  halo.circle(0, 0, 12).fill({ color: 0xfff5cf, alpha: 0.65 });
  halo.circle(0, 0, 6).fill({ color: 0xffffff, alpha: 0.92 });
  const offGlass = new PIXI.Graphics();
  offGlass.ellipse(0, 0, 9, 13).fill({ color: 0x323648, alpha: 0.62 });
  box.addChild(halo, offGlass);
  // Physical switch-down artwork shown over the wall switch plate when the light is flipped off.
  const so = A.switchOff;
  const switchOffSpr = new PIXI.Sprite(textureFromUrl(aptPieceUrl(so.piece, hires)));
  switchOffSpr.label = 'apartment-switch-off';
  switchOffSpr.eventMode = 'none';
  switchOffSpr.x = so.x - APT_ROOM.x0;
  switchOffSpr.y = so.y + A.artTop;
  const fitSwOff = () => {
    if (switchOffSpr.destroyed) return;
    switchOffSpr.width = so.w;
    switchOffSpr.height = so.h;
  };
  fitSwOff();
  if (switchOffSpr.texture?.source && !isLoaded(switchOffSpr.texture.source)) onLoaded(switchOffSpr.texture.source, fitSwOff);
  shell.addChild(switchOffSpr, box);
  // #1896: `bulb` is the room's saved setting (js/home-lights.js bulbLevel), dimmed as a placed lamp is.
  const syncBulb = (bulb) => {
    const level = bulbLevel(bulb);
    const lit = level > 0;
    halo.visible = lit;
    halo.alpha = dimmedArtAlpha(level);
    offGlass.visible = level < 1;
    offGlass.alpha = lit ? 1 - dimmedArtAlpha(level) : 1;
    switchOffSpr.visible = !lit;
    box.homeLight = null;
    if (lit) markHomeLight(PIXI, box, halo, 'apartment_bulb', '', { level, light: APARTMENT_BULB_LIGHT });
    root.bulbOn = lit;
    root.bulbLevel = level;
    engine.setData?.('homeAptBulb', lit ? 'on' : 'off');
    engine.setData?.('homeAptBulbLevel', String(level));
  };
  root.bulbBox = box;
  root.switchOffSpr = switchOffSpr;
  root.syncBulb = syncBulb;
  syncBulb(initial);
  return box;
}

/** #1315 (I484): clickable hit target over the apartment's painted wall light switch by the hall door. */
function apartmentSwitchSprite(engine) {
  const { PIXI } = engine;
  const S = APARTMENT.wallSwitch;
  const sw = new PIXI.Graphics();
  sw.rect(-S.w / 2, -S.h / 2, S.w, S.h).fill({ color: 0xffffff, alpha: 0.001 });
  sw.x = S.x;
  sw.y = S.y;
  sw.zIndex = 8;
  sw.label = 'apartment-light-switch';
  return sw;
}

/** The apartment's door back to the hall (js/apartment.js APARTMENT.door), a sprite at its place. */
function apartmentDoorSprite(engine) {
  const { PIXI } = engine;
  const D = APARTMENT.door;
  const door = new PIXI.Sprite(textureFromUrl(decoUrl(D.sprite)));
  anchorBottomCentre(door, 'deco');
  door.width = D.w;
  door.height = D.h;
  const tex = door.texture;
  if (tex?.source && !isLoaded(tex.source)) {
    onLoaded(tex.source, () => {
      if (door.destroyed) return;
      door.width = D.w;
      door.height = D.h;
    });
  }
  door.x = D.x;
  door.y = D.y;
  door.zIndex = 8;
  door.label = 'apartment-door';
  return door;
}

/**
 * Your apartment (js/apartment.js): the room behind your apartment door, its furniture yours (the
 * house's storage), Decorate as in a house room (its furniture, and since #854 its swatches: the room
 * rebuilt from segments over the art, js/apartment-style.js), no back yard; Cultivate on the balcony's bed (BALCONY_BED: its two spots, no
 * Expand); its door back to the hall you came from (Leave: the
 * home's way back, homeState.returnLocation, is the hall at your door).
 */
/** Shared dependencies passed to js/bog-apartment.js builders (keeps bog-apartment.js free of circular imports). */
function bogApartmentDeps() {
  return {
    textureFromUrl,
    decoUrl,
    anchorBottomCentre,
    isLoaded,
    onLoaded,
    clockSkyView,
    farLayerTint,
    gradientColourAt,
    multiplyColour,
    hex6,
    shellLines,
    furniturePlatforms,
    furnitureBarriers,
    drawStampMarks,
    apartmentRoom,
    apartmentPieceView,
    wantsHiresPieces,
    roomPieces,
    markHomeLight,
    // #1619: a greenhouse ceiling's glass and sky in the pods.
    isGreenhouseCeiling,
    greenhouseGlassEnabled,
    paintGreenhouseCeilingSky,
    INTERIOR,
    HOME_OUTSIDE_FILL,
    HOME_OUTSIDE_SKY,
    PHONE_HOME_MIN_VIEW_W,
    APT_SKY_Z,
  };
}

function apartmentScene(engine) {
  decor = apartmentDecor();
  const aptStreet = aptAt?.street || engine.query?.('apartmentShortcut', engine)?.street || '';
  const bog = isBogApartmentStreet(aptStreet);
  setBogApartment(bog, BOG_APARTMENT.height);
  if (bog) {
    const bogOverride = showroomActive ? null : (engine.param?.('bogstyle') || null);
    const resolvedBogStyle = resolveBogStyle(decor, aptAt, bogOverride);
    // #1411: persist resolved Bog layout on aptDecor (unless previewing via &bogstyle=) so
    // slice.apartment.bogLayout is always saved and preserved even after leaving (aptAt = null).
    if (!bogOverride && !decor.bogLayout) decor.bogLayout = resolvedBogStyle;
    // #1375: settle migrated furniture inside the active Bog pod's walls/ceiling and clear of its doorway.
    fitBogApartmentFurniture(decor, resolvedBogStyle);
    return bogApartmentScene(engine, {
      ...bogApartmentDeps(),
      aptAt,
      decor,
      homeX,
      HOMES_FEATURE_ID,
      setScene: (s) => { scene = s; },
      resetLastWallX: () => { lastWallX = null; },
      setAptLive: (v) => { aptLive = v; },
      clearRockTarget: () => { rockTarget = null; },
      addFurnitureLayers,
      renderFurniture,
      spawnCultivations,
      bogCellarCult,
      afterEnter,
      bogOverride,
    });
  }
  // #1759: entering a confirmed non-Bog (Tower) apartment strips any stale Bog fields left on room 0
  // from pre-v0.122.0 shared apartments, so Tower placement bounds stay full-width.
  if (aptStreet && clearBogApartmentFields(decor) && !showroomActive) engine.save?.();
  const background = apartmentBackground(engine, decor, { bog: false });
  const A = APARTMENT;
  return {
    tsid: APARTMENT_TSID,
    label: aptAt?.label || APARTMENT_ROOM_TEXT.fallbackLabel,
    hubName: aptAt?.hall || '',
    width: A.width,
    groundY: A.floorY,
    background,
    apartment: true,
    spawnFor(opts = {}) {
      if (opts.arrive === 'exact' && Number.isFinite(opts.spawnX)) return Math.max(A.walkLeft, Math.min(A.walkRight, opts.spawnX));
      if (homeX(engine) != null) return Math.max(A.walkLeft, Math.min(A.walkRight, A.x0 + homeX(engine)));
      return A.arriveX;
    },
    spawnTargets() {
      scene = { room: 'interior', apartment: true, background, furnitureLayer: null, furnitureFrontLayer: null, ghost: null, markers: null };
      lastWallX = null;
      aptLive = true;
      const door = apartmentDoorSprite(engine);
      engine.entityLayer.addChild(door);
      const target = engine.register({
        classId: 'apartment_door',
        featureId: HOMES_FEATURE_ID,
        label: APARTMENT_ROOM_TEXT.doorLabel,
        subtitle: APARTMENT_ROOM_TEXT.leaveTip(aptAt?.hall || aptAt?.label || 'the hall'),
        sprite: door,
        state: { room: 'apartment' },
      });
      // #1315 (I484) & #1342 (I495): clickable light switch on the right wall wired to the ceiling bulb (unregistered completely when stock bulb removed).
      let switchTarget = null;
      if (scene) scene.aptSwitchTarget = null;
      if (!decor?.bareBulbHidden) {
        syncApartmentSwitchTarget(engine);
        switchTarget = scene?.aptSwitchTarget || null;
      }
      rockTarget = null;
      return { door: target, lightSwitch: switchTarget };
    },
    enter() {
      const layers = addFurnitureLayers(engine, A.x0);
      scene.furnitureLayer = layers.back;
      scene.furnitureFrontLayer = layers.front;
      renderFurniture(engine);
      // The balcony's bed: its 2 x 2 garden and what you have cultivated there (BALCONY_BED).
      spawnCultivations(engine, balconyCult());
      afterEnter(engine);
      engine.setData?.('homeApartment', aptAt ? `${aptAt.street}:${aptAt.lot}` : 'in');
      engine.setData?.('homeBalcony', balconyCult().items.map((r) => `${r.protoClass.replace('proto_', '')}@${r.rx}`).join(','));
    },
  };
}

/**
 * Your apartment is no longer yours (given up, or the site says you hold none): what was set out in it
 * comes home, as Glitch packed a place you left (inc_pols.js pack_moving_boxes 1197-1291). Its pieces
 * go back into your furniture storage (the Furniture tab), styles and all (pickUpFurniture), and a
 * trophy case's trophies with them (inc_pols.js 200-210); what the cabinets and display boxes held
 * and the stacks left on its floor (RH_HOME_APT) go into a Moving Box that waits in your house
 * (features/moving-box-feature.js), each stack whole (js/whole-stack.js, R63: a bag with what it holds
 * and its name, as consume moved each itemstack whole, bag_moving_box.js 165-210; #873). Everything
 * stays in the save, so the ledger counts it as before.
 * The balcony (BALCONY_BED) goes back to the template's 2 x 2 garden, as pols_reset reset a POL's
 * gardens and turned its trees back to Patches (inc_pols.js 792-854); what was in its gardens goes into
 * the same Moving Box as garden.js plotGivenBack says: an unripe plot its seed back, a ripe one a plain
 * hand harvest (no skill bonus), so no seed a player sowed is lost and nothing grows by giving up.
 * A tree grown in a balcony Patch and the iMG its cultivations cost are not given back (Glitch kept
 * neither; a call for Austin, 2026-11-30).
 * #873 guard (Austin 2026-12-01, "selling an apartment/house can't lose items"): it is all tried first on
 * a copy, and a census of what leaves is compared with what would arrive; on any difference nothing
 * moves and it answers { ok: false, refused, short, msg }. `dryRun`: only that check (quarter-feature
 * asks before a sale). `copy`: the stack copy (wholeStacks; tests pass a lossy one).
 * #1123 part 2: `keep` ({ street, lot, settings }: a sale) sets the arrangement aside first, for a rebuy
 * within a game day (keepBuyback).
 * Returns { ok, pieces, items, plantings } moved (zeros when nothing was there).
 */
/** #1686 pre-release guard: pack placed Magic Sticks, Remote Herdkeeping machines, and their collected output. */
const HERD_MACHINE_OUTPUT = Object.freeze({
  meat_collector: 'meat',
  butterfly_milker: 'milk_butterfly',
});

function husbandryGiveBackStacks(engine, tsid) {
  const slot = engine.streetSlot?.('animal-husbandry', tsid);
  if (!slot || typeof slot !== 'object') return [];
  const counts = {};
  const add = (cls, n = 1) => {
    const qty = Math.floor(Number(n) || 0);
    if (!cls || qty <= 0) return;
    counts[cls] = (counts[cls] || 0) + qty;
  };
  for (const s of Array.isArray(slot.sticks) ? slot.sticks : []) add(s?.classTsid, 1);
  for (const m of Array.isArray(slot.machines) ? slot.machines : []) {
    if (!m?.classTsid) continue;
    add(m.classTsid, 1);
    const outCls = HERD_MACHINE_OUTPUT[m.classTsid];
    if (outCls && Number(m.inside) > 0) add(outCls, m.inside);
  }
  return Object.entries(counts).map(([classTsid, count]) => ({ classTsid, count }));
}

function clearHusbandrySlot(engine, tsid) {
  const slot = engine.streetSlot?.('animal-husbandry', tsid);
  if (slot && typeof slot === 'object') for (const k of Object.keys(slot)) delete slot[k];
}

export function apartmentGiveBack(engine, { where = '', dryRun = false, copy = wholeStacks, keep = null, room = 0, street = '' } = {}) {
  const out = { pieces: 0, items: 0, plantings: 0 };
  // R99: the room of the apartment being given up, whichever was shown last.
  if (cleanRoomNo(room) !== homeRoomNo('apartment')) {
    if (inApartment()) return { ...out, ok: false, refused: true, short: [], msg: APARTMENT_ROOM_TEXT.packRefused };
    useHomeRoom('apartment', room);
    aptAt = null;
    lastAptAt = null;
  }
  const bogHere = isBogApartmentStreet(street || aptAt?.street || keep?.street);
  const cultState = bogHere ? bogCult : aptCult;
  // What grew on the balcony (or root cellar) comes back as garden.js plotGivenBack says (nothing changes yet).
  const grownStacks = [];
  if (cultState) {
    out.plantings = cultState.items.length;
    const grown = {};
    for (const garden of Object.values(cultState.gardens || {})) {
      for (const plot of Object.values(garden?.plots || {})) {
        const back = plotGivenBack(plot, garden?.gardenType);
        if (back) grown[back.classTsid] = (grown[back.classTsid] || 0) + back.count;
      }
    }
    for (const [cls, n] of Object.entries(grown)) grownStacks.push({ classTsid: cls, count: n });
  }
  // #873 guard: the whole give-up is tried first on a copy of the place, and the census of what leaves
  // (every stack, what each bag holds, each piece and trophy) is compared with what would arrive (the
  // Moving Box the house would keep, the furniture storage). Anything missing or extra and nothing
  // moves: the give-up is refused and everything stays where it was.
  const herdStacks = husbandryGiveBackStacks(engine, placeKey(APARTMENT_TSID));
  const rows = ownGroundRows(engine, placeKey(APARTMENT_TSID)).filter((r) => r && Number(r.count) > 0);
  const trial = aptDecor ? JSON.parse(JSON.stringify({ placed: apartmentDecor().placed, storage: houseDecor.storage || {}, styles: houseDecor.styles || {} })) : null;
  const lifted = trial ? liftApartmentDecor(trial, copy) : { stacks: [], pieces: 0, leaving: {}, storageIn: {} };
  const stacks = [...copy(grownStacks), ...copy(herdStacks), ...lifted.stacks, ...copy(rows)];
  const storageGot = {};
  for (const [cls, n] of Object.entries(trial?.storage || {})) {
    const d = (Number(n) || 0) - (Number(houseDecor.storage?.[cls]) || 0);
    if (d) storageGot[cls] = d;
  }
  const kept = stacks.length ? engine.query?.('movingBoxPack', { where, stacks, dryRun: true }, engine) : [];
  const arriving = stackCensus((Array.isArray(kept) ? kept : []).flatMap((box) => box?.items || []), { ...storageGot });
  const want = stackCensus([...grownStacks, ...herdStacks, ...rows], { ...lifted.leaving });
  for (const [cls, n] of Object.entries(lifted.storageIn)) want[cls] = (want[cls] || 0) + n;
  const short = [...censusShort(want, arriving), ...censusShort(arriving, want).map((r) => ({ ...r, extra: true }))];
  if (short.length) {
    engine.setData?.('homeApartmentGiveBack', `refused:${short.map((r) => `${r.classTsid}${r.extra ? '+' : '-'}${r.missing}`).join(',')}`);
    return { ...out, ok: false, refused: true, short, msg: APARTMENT_ROOM_TEXT.packRefused };
  }
  if (dryRun) return { ...out, ok: true, pieces: lifted.pieces, items: stacks.length };
  // #1123 part 2: how it was set out, before anything moves (a rebuy within a game day puts it back).
  if (keep) keepBuyback(engine, 'apartment', keep, aptDecor ? apartmentDecor() : null);
  // It all fits: now for real, the same steps on the place itself.
  if (cultState) {
    for (const item of cultState.items) if (item.depleted) projectApi.unregister?.(restoreJobId(item, cultState), { dropRow: true });
    if (bogHere) bogCult = null;
    else aptCult = null;
    // Its Patches' plots and trees, and any resource node, are the place's: the next apartment starts bare.
    for (const id of ['patches', 'resource-nodes']) {
      const slot = engine.streetSlot?.(id, APARTMENT_TSID);
      if (slot && typeof slot === 'object') for (const k of Object.keys(slot)) delete slot[k];
    }
  }
  clearHusbandrySlot(engine, placeKey(APARTMENT_TSID));
  if (aptDecor) {
    out.pieces = liftApartmentDecor(apartmentDecor(), copy).pieces;
    clearBogApartmentFields(aptDecor);
  }
  if (rows.length) {
    for (const r of rows) r.count = 0;
    pruneOwnGround(engine, placeKey(APARTMENT_TSID));
    engine.droppedItemsChanged?.();
  }
  out.items = stacks.length;
  if (stacks.length) engine.query?.('movingBoxPack', { where, stacks }, engine);
  aptAt = null;
  lastAptAt = null;
  engine.setData?.('homeApartmentGiveBack', `${out.pieces}:${out.items}`);
  if (out.pieces || out.items || out.plantings) engine.save?.();
  return { ...out, ok: true };
}

/**
 * The apartment's pieces back into furniture storage (`state` its decor: placed, storage, styles):
 * each cabinet's and display box's stacks taken out whole by `copy` (R63: a stored bag with what it
 * holds, its name and sort), a trophy case's trophies to storage, then every piece picked up, riders
 * with their piece. Mutates `state`. Returns { stacks (for the Moving Box), pieces (lifted), leaving
 * (the census of the stacks taken out, read from the slots themselves), storageIn (class -> n: the
 * pieces and trophies that should reach storage) }.
 */
function liftApartmentDecor(state, copy = wholeStacks) {
  const stacks = [];
  const leaving = {};
  const storageIn = {};
  const trophies = {};
  for (const row of state.placed) {
    if (row?.classTsid) storageIn[row.classTsid] = (storageIn[row.classTsid] || 0) + 1;
    const slots = (Array.isArray(row.contents) ? row.contents : []).filter(Boolean);
    stacks.push(...copy(slots));
    stackCensus(slots, leaving);
    if (row.display?.classTsid) {
      stacks.push(...copy([row.display]));
      stackCensus([row.display], leaving);
    }
    if (row.classTsid === KEEPSAKE_CLASS && row.strung === true) {
      const stringStack = { classTsid: STRING_CLASS, count: 1 };
      stacks.push(...copy([stringStack]));
      stackCensus([stringStack], leaving);
    }
    for (const t of Array.isArray(row.trophies) ? row.trophies : []) if (t) trophies[t] = (trophies[t] || 0) + 1;
    delete row.contents;
    delete row.display;
    delete row.strung;
    delete row.trophies;
  }
  let pieces = 0;
  // Riders come up with their piece; a loop takes whatever is left (a piece that won't come up stays
  // out of storage, and the census above then refuses the give-up).
  for (let guard = 0; state.placed.length && guard < 1000; guard += 1) {
    const res = pickUpFurniture(state, state.placed[0].id);
    if (!res.ok) state.placed.shift();
    else pieces += res.lifted.length;
  }
  for (const [cls, n] of Object.entries(trophies)) {
    state.storage[cls] = (state.storage[cls] || 0) + n;
    storageIn[cls] = (storageIn[cls] || 0) + n;
  }
  return { stacks, pieces, leaving, storageIn };
}

/**
 * Into your apartment through its door (features/quarter-feature.js): where you are is noted
 * ({ street, lot, label, hall }), then the trip home lands in the apartment, the hall you stood in
 * being the home's way back (teleportHome's source). False when it can't start (no home, a trip
 * home refused); the note goes again then.
 */
export async function enterApartment(engine, at) {
  const spot = normalizeApartmentAt(at);
  if (!spot || typeof engine?.homeTravel !== 'function') return false;
  const was = aptAt;
  aptAt = spot;
  lastAptAt = spot;
  useHomeRoom('apartment', spot.room);
  let res = null;
  try {
    res = await engine.homeTravel('teleport-inside', { door: spot.label, throughDoor: true });
  } catch (err) {
    console.warn('[homes] apartment', err?.message || err);
  }
  const ok = res === true || res?.ok === true;
  if (!ok) aptAt = was;
  engine.setData?.('homeApartmentLast', ok ? `in:${spot.lot}` : `refused:${res?.reason || 'no'}`);
  return ok;
}

/* ------------------------------------------------------------------ */
/* Your treehouse (js/treehouse.js; solo test only, features/treehouse-feature.js) */
/* ------------------------------------------------------------------ */

/**
 * The treehouse room's backdrop (ours, as the 2011 render of GF_POL shows it): the sky going down into the
 * forest's green, Tiny Speck's pines behind the room and the trunk it stands on under it; then the room,
 * treehouse_interior_01 at its stage size (CC0). No swatches: its walls, deck and roof are the art's.
 */
function treehouseBackground(engine, state) {
  const { PIXI } = engine;
  const T = TREEHOUSE;
  const root = new PIXI.Container();
  root.sortableChildren = true;
  const back = new PIXI.Container();
  back.zIndex = -10;
  // #1044 (lane treehome1206): the clock sky's stars and meteors stand among these pieces, by zIndex (TREE_SKY_Z).
  back.sortableChildren = true;
  const sky = new PIXI.Graphics();
  sky.zIndex = TREE_SKY_Z.sky;
  sky.label = 'treehouse-sky';
  // Lane treeyard: out past the open back, the garden yard (TREEHOUSE.yard) under a sky that fades into the
  // far forest's haze, rows of pines going down behind the yard's own trees.
  const FOREST = T.forest;
  const Y = treehouseYard();
  // Lane treeq: a Ground treehouse (its yard at floor level): no step tree, no landing, no trunk under the room.
  const groundHouse = Y.floorLevel === true;
  const skyX0 = Math.min(T.sky.x0, Y.left - 240);
  const skyY1 = Math.max(T.sky.y1, Y.bottom + 200);
  // #1044: the clock's look (three stops) over the same span, or the room's own sky into the haze by day.
  const veils = [];
  const paintSky = (look) => {
    sky.clear();
    const bands = look
      ? skyBands(0, 0, T.sky.y0, 1300).map((band, i, all) => ({ ...band, color: gradientColourAt(look.stops, look.at, all.length > 1 ? i / (all.length - 1) : 0) }))
      : skyBands(T.sky.top, FOREST.haze, T.sky.y0, 1300);
    for (const band of bands) sky.rect(skyX0, band.y, T.sky.x1 - skyX0, band.h).fill(band.color);
    sky.rect(skyX0, 1300, T.sky.x1 - skyX0, skyY1 - 1300).fill(look ? look.stops[2] : FOREST.haze);
    // The haze between the rows takes the horizon's colour, so at night the far rows fade into the dark.
    for (const veil of veils) {
      veil.clear();
      veil.rect(skyX0, T.sky.y0, T.sky.x1 - skyX0, skyY1 - T.sky.y0).fill({ color: look ? look.stops[2] : FOREST.haze, alpha: FOREST.veil });
    }
  };
  back.addChild(sky);
  // #1044: the far pieces the clock's look tints by depth (farLayerTint: 1 the furthest).
  const far = [];
  const tinted = (piece, base, depth) => {
    far.push({ depth, apply: (t) => { piece.tint = multiplyColour(base, t); } });
    back.addChild(piece);
    return piece;
  };
  // Far rows first; a thin veil of the haze over what is drawn before each nearer row, so the far ones fade.
  const rows = (Y.pineRows || FOREST.pineRows).length;
  (Y.pineRows || FOREST.pineRows).forEach((row, i) => {
    const z = TREE_SKY_Z.forest + 0.01 * (2 * i + 1);
    if (i) {
      const veil = new PIXI.Graphics();
      veil.zIndex = z - 0.01;
      veils.push(veil);
      back.addChild(veil);
    }
    const depth = rows > 1 ? 1 - ((1 - TREE_PINE_DEPTH) * i) / (rows - 1) : 1;
    for (let x = skyX0 + (i % 2 ? 190 : 0); x < T.sky.x1 + 230; x += 380) {
      const pine = decoSprite(PIXI, { s: 'forestShape_pine', w: 460, h: 260, scale: 1, tint: row.tint }, x, row.y);
      pine.zIndex = z;
      pine.label = 'treehouse-far-pine';
      tinted(pine, row.tint, depth);
    }
  });
  // The yard (lane treeyard): its far trees and bushes, the forest floor in front of them, then what stands
  // on the floor and the bushes along the bottom, each tinted by the clock at its depth.
  const yardZ = { far: TREE_SKY_Z.trees, floor: TREE_SKY_Z.trunk + 0.2, front: TREE_SKY_Z.trunk + 0.6 };
  const yardDepth = { far: TREE_PINE_DEPTH, floor: TREE_TRUNK_DEPTH, front: TREE_TRUNK_DEPTH };
  const ground = new PIXI.Graphics();
  ground.rect(skyX0, Y.groundTop, T.sky.x1 - skyX0, skyY1 - Y.groundTop).fill(0xffffff);
  ground.label = 'treehouse-yard-ground';
  ground.zIndex = TREE_SKY_Z.trunk - 0.4;
  ground.tint = Y.ground;
  tinted(ground, Y.ground, TREE_TRUNK_DEPTH);
  Y.pieces.forEach((p, i) => {
    const piece = decoSprite(PIXI, { s: p.s, w: p.w, h: p.h, scale: p.scale, tint: p.tint ?? 0xffffff }, p.x, p.y, p.flip === true);
    piece.label = `treehouse-yard-${p.layer}`;
    piece.zIndex = (p.layer === 'far' ? TREE_SKY_Z.trees - 0.3 : yardZ[p.layer]) + i * 0.0001;
    // The far bush rows lie along the floor's top edge, in front of it (they hide its straight line).
    if (p.layer === 'far' && p.s.startsWith('bush_patch')) piece.zIndex = TREE_SKY_Z.trunk - 0.35 + i * 0.0001;
    tinted(piece, p.tint ?? 0xffffff, yardDepth[p.layer]);
    // Lane treeq: a Ground treehouse's front bushes stand in front of the room's foot (the ground over its underside).
    if (groundHouse && p.layer === 'front') {
      piece.zIndex = 0.3 + i * 0.0001;
      root.addChild(piece);
    }
  });
  // Lane treeq: the forest floor in front of the room's underside: the room stands on the ground.
  if (groundHouse) {
    const foot = new PIXI.Graphics();
    foot.rect(0, INTERIOR.floorY + TREEHOUSE_GROUND_FOOT_DY, T.sky.x1, skyY1 - INTERIOR.floorY - TREEHOUSE_GROUND_FOOT_DY).fill(0xffffff);
    foot.label = 'treehouse-ground-foot';
    foot.zIndex = 0.2;
    foot.tint = Y.ground;
    tinted(foot, Y.ground, TREE_TRUNK_DEPTH);
    root.addChild(foot);
  }
  // The step tree and its steps (TREEHOUSE.yard.steps): the planks down its trunk from the landing.
  const S = Y.steps || TREEHOUSE.yard.steps;
  const stepTree = decoSprite(PIXI, { s: S.tree.sprite, w: S.tree.w, h: S.tree.h, scale: S.tree.scale }, S.x + Math.round((0.5 - S.tree.trunkX) * S.tree.w * S.tree.scale), S.tree.footY);
  stepTree.label = 'treehouse-step-tree';
  stepTree.zIndex = TREE_SKY_Z.trunk + 0.3;
  tinted(stepTree, 0xffffff, TREE_TRUNK_DEPTH);
  stepTree.visible = !groundHouse;
  const steps = treehouseSteps(INTERIOR.floorY);
  const planks = steps.planks.map((pl, i) => {
    const plank = decoSprite(PIXI, { s: S.plank.sprite, w: S.plank.w, h: S.plank.h, scale: 1 }, pl.x, pl.y, i % 2 === 1);
    plank.label = 'treehouse-step-plank';
    plank.visible = !groundHouse;
    plank.zIndex = TREE_SKY_Z.trunk + 0.4 + i * 0.001;
    return tinted(plank, 0xffffff, TREE_TRUNK_DEPTH);
  });
  // The trunk under the room (its dark top hidden behind the room's underside, as in the render).
  const K = T.trunk;
  const trunk = decoSprite(PIXI, { s: K.sprite, w: K.w, h: K.h, scale: 1 }, K.x, K.y);
  trunk.zIndex = TREE_SKY_Z.trunk;
  trunk.visible = !groundHouse;
  tinted(trunk, 0xffffff, TREE_TRUNK_DEPTH);
  paintSky(null);
  // #1044 (lane treehome1206): the back ledge's sky follows the clock as the apartment's balcony does: the
  // stars over the sky, meteors in front of the far forest and behind the tall pines, the pieces tinted by
  // depth. The room stays indoors (homePlace 'balcony': js/sky-clock.js homePlaceAt, the room from outsideX on).
  const clockSky = clockSkyView(PIXI, back, {
    starZ: TREE_SKY_Z.stars,
    meteorZ: TREE_SKY_Z.meteors,
    paint: paintSky,
    tint: (look) => {
      for (const piece of far) piece.apply(look ? farLayerTint(look.art, piece.depth) : 0xffffff);
    },
  });
  root.addChild(back);
  const art = new PIXI.Sprite(textureFromUrl(decoUrl(T.art)));
  const fit = () => {
    if (art.destroyed) return;
    art.width = T.artW;
    art.height = T.artH;
  };
  fit();
  if (art.texture?.source && !isLoaded(art.texture.source)) onLoaded(art.texture.source, fit);
  art.x = 0;
  art.y = T.artTop;
  art.zIndex = 0;
  art.label = 'treehouse-room';
  root.addChild(art);
  // Past its right edge (round 2, Austin 2026-12-05: "can we expand out the right side edge?"): the art
  // stops in a straight cut there, so its own last columns are drawn on (as the apartment's are): the
  // wall and the deck from the cut, the room under the deck and its shelf from a column further in.
  const E = T.edge;
  const edges = [
    { label: 'treehouse-room-edge', fromX: T.artW - 1.5, y0: E.topY, y1: E.splitY, x: T.artW - 1, z: 0 },
    // Behind the art from where its underside curves in: the log ends there stay in front.
    { label: 'treehouse-room-edge-low', fromX: E.lowX, y0: E.splitY, y1: T.artH, x: E.lowStart, z: -1 },
  ].map((e) => {
    const sprite = new PIXI.Sprite(PIXI.Texture.EMPTY);
    sprite.label = e.label;
    sprite.x = e.x;
    sprite.y = T.artTop + e.y0;
    sprite.zIndex = e.z;
    root.addChild(sprite);
    return { ...e, sprite };
  });
  const stretch = () => {
    const src = art.texture?.source;
    if (!src?.width || !src?.height || !PIXI.Rectangle) return;
    const sx = src.width / T.artW;
    const sy = src.height / T.artH;
    for (const e of edges) {
      if (e.sprite.destroyed) continue;
      e.sprite.texture = new PIXI.Texture({ source: src, frame: new PIXI.Rectangle(Math.floor(e.fromX * sx), Math.floor(e.y0 * sy), Math.max(1, Math.floor(sx)), Math.floor((e.y1 - e.y0) * sy)) });
      e.sprite.width = E.w + T.artW - 1 - e.x;
      e.sprite.height = e.y1 - e.y0;
    }
  };
  if (art.texture?.source && isLoaded(art.texture.source)) stretch();
  else if (art.texture?.source) onLoaded(art.texture.source, stretch);
  root.edges = edges.map((e) => e.sprite);
  // The roof (lane treetop1206, G1376): the art stops flat at its top, so the round wall closes over it.
  const roof = treehouseRoofView(PIXI, art);
  root.addChild(roof);
  root.roof = roof;
  // Round 4 (Austin: "Use the branch boards"): the back ledge, the porch boards the quarter's houses
  // stand on, behind the room so the deck's end and the round door stand in front of their high middle.
  const L = treehouseLedge(INTERIOR.floorY);
  const ledge = decoSprite(PIXI, { s: L.sprite, w: L.w, h: L.h, scale: 1 }, L.x, L.y);
  ledge.zIndex = -1;
  ledge.label = 'treehouse-back-ledge';
  ledge.visible = !groundHouse;
  root.addChild(ledge);
  root.ledge = ledge;
  // Decorate's marks and the room's furniture are in room x from x0 (home-decor.js placementRoom).
  const house = new PIXI.Container();
  house.x = T.x0;
  house.zIndex = 1;
  const shell = new PIXI.Container();
  const marks = new PIXI.Graphics();
  house.addChild(shell, marks);
  root.addChild(house);
  root.art = art;
  root.shell = shell;
  root.marks = marks;
  root.house = house;
  root.houseX = T.x0;
  // #1044 (lane treehome1206): the back ledge is out of doors, the room from its back wall on indoors.
  root.homePlace = 'balcony';
  root.homeInterior = true;
  root.outsideX = T.back.wallX;
  // Homes at night (js/home-night.js homeNightScope): the dark is the round room inside its log ring
  // (js/treehouse.js treehouseInside), intersected with the room art's alpha (#1150, so the round window
  // shows the open night sky), never the logs, the roof over it, the sky round it, the ledge or the
  // trunk and yard under it (Austin 2026-12-09: "I'd like the roofs to also stay light as the outdoors").
  // A Ground one's dark stops at the forest floor in front of its underside (integ1210, treehouseNightInside).
  root.nightInside = { ...treehouseNightInside(INTERIOR.floorY, groundHouse), shapes: [art, ...root.edges, roof.wall] };
  root.skyGradient = { top: hex6(T.sky.top), bottom: hex6(T.forest.haze), ownStars: false };
  root.setSkyLook = clockSky.setSkyLook;
  root.skyLookNow = clockSky.skyLookNow;
  root.meteorLayer = clockSky.meteorLayer;
  // The scene is drawn in world px (no parallax): only the stars and meteors follow the view.
  root.updateParallax = (camX, camY, vpW, vpH, skyH = vpH) => clockSky.place(camX, camY, vpW, skyH);
  root.skyTop = HOME_OUTSIDE_SKY;
  root.room = {
    ...roomPieces(state, { floorY: INTERIOR.floorY }),
    pieces: [],
    walls: [],
    floor: [],
    ceiling: [],
    walkLeft: T.walkLeft - T.x0,
    walkRight: T.walkRight - T.x0,
    treehouse: true,
    // Round 3: no wall at the back (keepInsideWalls): past the round door the ledge, then the open air.
    backOpen: true,
  };
  // Lane treeyard: one location, as the 2011 render shows it: the camera looks over the yard from anywhere,
  // down to the scene's foot (no more open air past the back).
  root.worldH = Y.bottom;
  root.worldLeft = Y.left;
  root.groundTreehouse = groundHouse;
  root.cameraLeftFor = () => treehouseCameraLeft();
  root.phoneMinViewW = PHONE_HOME_MIN_VIEW_W;
  root.platformsScreen = [
    ...treehouseFloorLines(GROUND_Y),
    ...shellLines({ ceilingY: INTERIOR.ceilingY }, 0, T.width),
    ...furniturePlatforms(state, T.x0),
  ];
  // The steps down the step tree (game.js climb walls) and the yard's walls (its ends).
  root.walls = groundHouse ? [] : [steps.wall];
  root.stepPlanks = planks;
  root.stepTree = stepTree;
  root.yardGround = ground;
  root.barriers = [...treehouseYardWalls(GROUND_Y), ...furnitureBarriers(state, T.x0, GROUND_Y)];
  // No swatches here: nothing to redraw.
  root.redraw = () => false;
  root.treehouse = true;
  return root;
}

/**
 * The treehouse's roof (js/treehouse.js treehouseRoof; lane treetop1206, G1376): the art's own plain wall
 * mirrored up from its flat top, inside the curve its log ends lie on, and its log ends (tools/treehouse-roof,
 * cut from the room's SWF) going on along that curve over the top. In front of the room's art, so the two
 * log ends the art's top cuts in half are whole again; behind the furniture.
 */
function treehouseRoofView(PIXI, art) {
  const T = TREEHOUSE;
  const R = treehouseRoof();
  const roof = new PIXI.Container();
  roof.label = 'treehouse-roof';
  roof.zIndex = 0.5;
  roof.top = R.top;
  const wall = new PIXI.Container();
  wall.label = 'treehouse-roof-wall';
  roof.addChild(wall);
  roof.wall = wall;
  // The curve's inside above the art's top (and a px into it, so no seam shows at the cut).
  const C = R.curve;
  const shape = [];
  for (let d = 0; d <= 180; d += 3) {
    const t = (d * Math.PI) / 180;
    shape.push(C.cx + C.rx * Math.cos(t), Math.min(C.cy - C.ry * Math.sin(t), R.wall.y + 1));
  }
  const clip = new PIXI.Graphics().poly(shape).fill(0xffffff);
  clip.label = 'treehouse-roof-wall-clip';
  wall.addChild(clip);
  wall.mask = clip;
  const W = R.wall;
  const across = Math.ceil((2 * C.rx) / W.w) + 1;
  const tiles = [];
  for (let i = 0; i < across; i += 1) {
    const tile = new PIXI.Sprite(PIXI.Texture.EMPTY);
    tile.label = 'treehouse-roof-wall-tile';
    // Mirrored up from the cut (its row 0 meets the art's), every other one mirrored sideways, so each join is seamless.
    const flip = i % 2 === 1;
    tile.x = C.cx - C.rx + i * W.w + (flip ? W.w : 0);
    tile.y = W.y;
    tile.width = W.w;
    tile.height = W.h;
    tile.scale.y = -Math.abs(tile.scale.y || 1);
    if (flip) tile.scale.x = -Math.abs(tile.scale.x || 1);
    tiles.push(tile);
    wall.addChild(tile);
  }
  const cut = () => {
    const src = art.texture?.source;
    if (!src?.width || !src?.height || !PIXI.Rectangle) return;
    const sx = src.width / T.artW;
    const sy = src.height / T.artH;
    const tex = new PIXI.Texture({ source: src, frame: new PIXI.Rectangle(Math.floor(W.x * sx), 0, Math.floor(W.w * sx), Math.floor(W.h * sy)) });
    for (const tile of tiles) {
      if (tile.destroyed) continue;
      const fx = Math.sign(tile.scale.x) || 1;
      tile.texture = tex;
      tile.width = W.w;
      tile.height = W.h;
      tile.scale.x = fx * Math.abs(tile.scale.x);
      tile.scale.y = -Math.abs(tile.scale.y);
    }
  };
  if (art.texture?.source && isLoaded(art.texture.source)) cut();
  else if (art.texture?.source) onLoaded(art.texture.source, cut);
  // The log ends, drawn at 3x from their vectors (sharp at every zoom).
  for (const log of R.logs) {
    const tex = textureFromUrl(log.url, { raw: true, width: log.w * 3, height: log.h * 3, resolution: 3 });
    const end = new PIXI.Sprite(tex);
    end.label = 'treehouse-roof-log';
    end.anchor?.set?.(0.5);
    end.x = log.x;
    end.y = log.y;
    end.width = log.w;
    end.height = log.h;
    const fit = () => {
      if (end.destroyed) return;
      end.width = log.w;
      end.height = log.h;
    };
    if (tex?.source && !isLoaded(tex.source)) onLoaded(tex.source, fit);
    roof.addChild(end);
  }
  return roof;
}

/** The treehouse's way out (TREEHOUSE.door: door_asset_treehouse_interior at the deck's right end). */
function treehouseDoorSprite(engine) {
  const { PIXI } = engine;
  const D = TREEHOUSE.door;
  const door = new PIXI.Sprite(textureFromUrl(decoUrl(D.sprite)));
  anchorBottomCentre(door, 'deco');
  const fit = () => {
    if (door.destroyed) return;
    door.width = D.w;
    door.height = D.h;
  };
  fit();
  if (door.texture?.source && !isLoaded(door.texture.source)) onLoaded(door.texture.source, fit);
  door.x = D.x;
  door.y = D.y;
  door.zIndex = 8;
  door.label = 'treehouse-door-out';
  return door;
}

/**
 * #1060: the Back Gate at the yard's far end (js/treehouse.js treehouseBackGate): a street signpost whose one arm
 * reads Back Gate and points out to the left (makeHomeSignpost's, Tiny Speck's post and arm), the stake-and-rail
 * fence of The Next Step behind it. The container's origin is the post's foot; the owner's and a visitor's scene
 * both draw it, and Enter on it leaves as the front door does.
 */
export function treehouseGateSprite(engine) {
  const { PIXI } = engine;
  const G = treehouseBackGate();
  const gate = oneArmSignpost(PIXI, TREEHOUSE_TEXT.gateLabel, { left: true });
  // The fence behind the post (the post's own container, so its arm stays a board: game.js takeSceneArm).
  const F = G.fence;
  const fence = decoSprite(PIXI, { s: F.s, w: F.w, h: F.h, scale: F.scale }, F.x - G.x, 0);
  fence.label = 'treehouse-gate-fence';
  gate.addChildAt(fence, 0);
  for (const board of gate.signBoards || []) board.tip = TREEHOUSE_TEXT.gateLabel;
  Object.assign(gate, { x: G.x, y: G.y + 2, zIndex: 20, label: 'treehouse-back-gate', _worldHitW: WAY_OUT_HIT.w, _worldHitH: WAY_OUT_HIT.h, _promptLift: SIGN_PROMPT_LIFT });
  return gate;
}

/**
 * Your treehouse (js/treehouse.js): the round log room behind your treehouse's door, its furniture yours
 * (the house's storage), Decorate's Pack and Furniture tabs; no swatches, no Expand, no Cultivate, no
 * mailbox; its door back to the street you came from (the home's way back, homeState.returnLocation).
 */
function treehouseScene(engine) {
  decor = treehouseDecor();
  // Lane treeq: your treehouse is a Ground one (a ground quarter's lot): its yard at floor level.
  const ground = setTreehouseGround(isGroundTreehouse(engine.query?.('treehouseHeld', engine)?.style));
  const background = treehouseBackground(engine, decor);
  const T = TREEHOUSE;
  return {
    tsid: TREEHOUSE_TSID,
    label: TREEHOUSE_TEXT.label,
    hubName: treeAt?.label || '',
    width: T.width,
    groundY: GROUND_Y,
    background,
    treehouse: true,
    spawnFor(opts = {}) {
      // Lane treeyard: out past the round wall (the landing, the steps, the yard) stays out there.
      if (opts.arrive === 'exact' && Number.isFinite(opts.spawnX)) return opts.spawnX < T.back.wallX ? Math.max(treehouseYard().left + 40, opts.spawnX) : Math.max(T.walkLeft, Math.min(T.walkRight, opts.spawnX));
      // QA: ?homex= past the round back wall (T.x0 + homex < back.wallX) stands you out on the ledge (back.stepX), as Enter at its door does;
      // past the landing's end (lane treeyard), down in the yard at that x.
      if (homeX(engine) != null) {
        const wx = T.x0 + homeX(engine);
        if (ground && wx < T.back.wallX) return Math.max(treehouseYard().left + 40, Math.min(T.back.stepX, wx));
        if (wx < treehouseLedge(INTERIOR.floorY).endX) return Math.max(T.yard.left + 40, Math.min(T.yard.right - 40, wx));
        return wx < T.back.wallX ? T.back.stepX : Math.max(T.walkLeft, Math.min(T.walkRight, wx));
      }
      return T.arriveX;
    },
    /** Lane treeyard: standing past the landing's end is standing in the yard, on its floor. */
    spawnYFor(x, opts = {}) {
      if (Number.isFinite(opts.spawnY)) return opts.spawnY;
      if (ground) return Number.isFinite(x) && x < T.back.wallX ? treehouseYard().floorY : undefined;
      return Number.isFinite(x) && x < treehouseLedge(INTERIOR.floorY).endX ? T.yard.floorY : undefined;
    },
    spawnTargets() {
      scene = { room: 'interior', treehouse: true, background, furnitureLayer: null, furnitureFrontLayer: null, ghost: null, markers: null };
      lastWallX = null;
      treeLive = true;
      const door = treehouseDoorSprite(engine);
      engine.entityLayer.addChild(door);
      const target = engine.register({
        classId: 'treehouse_room_door',
        featureId: HOMES_FEATURE_ID,
        label: TREEHOUSE_TEXT.doorLabel,
        subtitle: TREEHOUSE_TEXT.leaveTip(treeAt?.label || 'the forest'),
        sprite: door,
        state: { room: 'treehouse' },
      });
      // Round 3: the round door at the back (art) answers Enter: out onto the ledge (walking does it too).
      const BD = TREEHOUSE.back.door;
      // A bare hit area over the art's door (as home-street-mp.js saleHitBox): nothing drawn.
      const backBox = new engine.PIXI.Container();
      const hit = new engine.PIXI.Graphics();
      hit.rect(-BD.w / 2, -BD.h, BD.w, BD.h).fill({ color: 0xffffff, alpha: 0.001 });
      backBox.addChild(hit);
      Object.assign(backBox, { x: BD.x, y: BD.y, zIndex: 8, label: 'treehouse-back-door', _worldHitW: BD.w, _worldHitH: BD.h });
      engine.entityLayer.addChild(backBox);
      const backDoor = engine.register({
        classId: 'treehouse_back_door',
        featureId: HOMES_FEATURE_ID,
        label: TREEHOUSE_TEXT.backDoorLabel,
        subtitle: ground ? TREEHOUSE_TEXT.backTipGround : TREEHOUSE_TEXT.backTip,
        sprite: backBox,
        state: { room: 'treehouse' },
      });
      // #1060: the Back Gate at the yard's far end: Leave, as the front door (your lot's porch).
      const gateSprite = treehouseGateSprite(engine);
      engine.entityLayer.addChild(gateSprite);
      const gate = engine.register({
        classId: TREEHOUSE_GATE_CLASS,
        featureId: HOMES_FEATURE_ID,
        label: TREEHOUSE_TEXT.gateLabel,
        subtitle: TREEHOUSE_TEXT.leaveTip(treeAt?.label || 'the forest'),
        sprite: gateSprite,
        state: { room: 'treehouse' },
      });
      rockTarget = null;
      return { door: target, backDoor, gate };
    },
    enter() {
      const layers = addFurnitureLayers(engine, T.x0);
      scene.furnitureLayer = layers.back;
      scene.furnitureFrontLayer = layers.front;
      renderFurniture(engine);
      // Lane treeyard: the yard's garden and three Patches (TREE_YARD_BED).
      spawnCultivations(engine, treeYardCult());
      afterEnter(engine);
      engine.setData?.('homeTreehouse', treeAt ? `${treeAt.street}:${treeAt.x}` : 'in');
      engine.setData?.('homeTreeYard', treeYardCult().items.map((r) => `${r.protoClass.replace('proto_', '')}@${r.rx}`).join(','));
    },
  };
}

/** Where you are in your treehouse as the save keeps it: { street, x, label } (its door's street), or null. PURE. */
export function normalizeTreehouseAt(row) {
  if (!row || typeof row !== 'object') return null;
  const street = typeof row.street === 'string' && /^G[A-Z0-9]{1,23}$/.test(row.street) ? row.street : '';
  const x = Math.round(Number(row.x));
  if (!street || !Number.isFinite(x)) return null;
  const label = typeof row.label === 'string' ? row.label.replace(/[\u0000-\u001f]/g, '').slice(0, 80) : '';
  const room = cleanRoomNo(row.room);
  return { street, x, label, ...(room ? { room } : {}) };
}

/**
 * Into your treehouse through its door (features/treehouse-feature.js): where it is noted, then the trip
 * home lands in the room, the street at its door being the home's way back (teleportHome's source).
 * False when it can't start (no home, a trip home refused, an online page); the note goes again then.
 */
/**
 * Housing Style Showroom (#1536): sandbox room switching, seeding, and reset helpers.
 * Only called by features/housing-showroom-feature.js inside a disposable practice copy.
 */
function ensureThreeHouseFloors() {
  if (floors.pending) {
    addFloor(floors, houseDecor);
  }
  while (floorCount(floors) < MAX_FLOORS && !floors.pending) {
    const curIdx = floorCount(floors) - 1;
    const curDecor = curIdx === 0 ? houseDecor : houseFloorDecor(curIdx);
    if (!curDecor) break;
    const doorX = curIdx === 0 ? 600 : 300;
    curDecor.placed.push({
      id: curDecor.nextId++,
      classTsid: DOOR_CLASS,
      slot: 'floor',
      x: doorX,
      y: floorRestY(DOOR_CLASS),
      facingRight: true,
      z: 1,
      on: null,
    });
    noteDoorPlaced(floors, curIdx, curDecor.nextId - 1);
    addFloor(floors, houseDecor);
  }
}

function stockShowroomStorage(classes = [], count = 20) {
  houseDecor.storage ||= {};
  const qty = Math.max(1, Math.floor(Number(count) || 20));
  for (const cls of classes) {
    if (!cls) continue;
    houseDecor.storage[cls] = Math.max(qty, Math.floor(Number(houseDecor.storage[cls]) || 0));
  }
  for (const upper of floors.upper || []) upper.storage = houseDecor.storage;
  if (aptDecor) aptDecor.storage = houseDecor.storage;
  if (treeDecor) treeDecor.storage = houseDecor.storage;
  otherRoomDecors();
}

function closeShowroomDialogs(engine) {
  if (mode) setMode(engine, null);
  if (housePickerOpen()) closeHousePicker();
  if (ui?.styles && !ui.styles.hidden) closeStyleDialog(engine);
  closeUpgradePicker(true);
}

export async function showroomEnterPlace(spec, engine) {
  if (!engine || typeof engine.enter !== 'function') return false;
  showroomActive = true;
  closeShowroomDialogs(engine);
  const place = String(spec?.place || 'house').toLowerCase();
  // Look inside (I733): the address of the home for sale, not the Showroom's own examples.
  const look = spec?.look || null;
  if (place === 'street') {
    aptAt = null;
    aptLive = false;
    setBogApartment(false);
    treeAt = null;
    treeLive = false;
    towerApi.clearFloor();
    floors.at = 0;
    floorArrivalX = null;
    return (await engine.enter(HOME_STREET_TSID, { useTransition: false })) !== false;
  }
  if (place === 'apartment') {
    aptAt = normalizeApartmentAt({
      street: 'GDOBRNDMU2V2Q34',
      lot: 240,
      label: '240 Gregarious Towers',
      hall: 'Gregarious Towers, floor 2',
      ...(look ? { street: look.street, lot: look.lot, label: look.label, hall: look.label.replace(/^\d+ /, '') } : {}),
    });
    lastAptAt = aptAt;
    treeAt = null;
    treeLive = false;
    towerApi.clearFloor();
    floors.at = 0;
    floorArrivalX = null;
    setBogApartment(false);
    clearBogApartmentFields(apartmentDecor());
    return (await engine.enter(APARTMENT_TSID, { useTransition: false })) !== false;
  }
  if (place === 'bog') {
    aptAt = normalizeApartmentAt({
      street: FROUGHTFUL_VILLA_TSID,
      lot: 101,
      label: '101 Froughtful Villa Apartments',
      hall: 'Froughtful Villa Apartments',
      ...(look ? { street: look.street, lot: look.lot, label: look.label, hall: look.label.replace(/^\d+ /, '') } : {}),
    });
    lastAptAt = aptAt;
    const bogStyle = BOG_APARTMENT_STYLES.includes(spec?.bogStyle) ? spec.bogStyle : 'twin';
    setBogApartmentLayout(apartmentDecor(), bogStyle);
    treeAt = null;
    treeLive = false;
    towerApi.clearFloor();
    floors.at = 0;
    floorArrivalX = null;
    return (await engine.enter(APARTMENT_TSID, { useTransition: false })) !== false;
  }
  if (place === 'treehouse') {
    aptAt = null;
    aptLive = false;
    setBogApartment(false);
    towerApi.clearFloor();
    floors.at = 0;
    floorArrivalX = null;
    treeAt = normalizeTreehouseAt({
      street: look ? look.street : 'GDOONWAYTREE001',
      x: 0,
      label: look ? look.label : 'Doon Way Treehouses',
    });
    lastTreeAt = treeAt;
    return (await engine.enter(TREEHOUSE_TSID, { useTransition: false })) !== false;
  }
  if (!look) ensureThreeHouseFloors();
  aptAt = null;
  aptLive = false;
  setBogApartment(false);
  treeAt = null;
  treeLive = false;
  towerApi.clearFloor();
  floorArrivalX = null;
  const floorIdx = Math.max(0, Math.min(floorCount(floors) - 1, Math.floor(Number(spec?.floor) || 0)));
  floors.at = floorIdx;
  if (spec?.frameStyle) {
    const targetDecor = houseFloorDecor(floorIdx) || houseDecor;
    setHomeFrameStyle(targetDecor, spec.frameStyle, { labTier: 5 });
  }
  return (await engine.enter(HOME_INTERIOR_TSID, { homeFloor: floorIdx, useTransition: false })) !== false;
}

export function showroomResetRoom(engine, stockClasses = [], count = 20) {
  if (!engine || !decor) return false;
  showroomActive = true;
  const wasDecorate = mode === 'decorate';
  if (mode) setMode(engine, null);
  if (inHouse()) {
    decor.placed = (decor.placed || []).filter((row) => row.classTsid === DOOR_CLASS);
  } else {
    decor.placed = [];
  }
  selected = null;
  placing = null;
  if (Array.isArray(stockClasses) && stockClasses.length) {
    stockShowroomStorage(stockClasses, count);
  }
  if (scene?.furnitureLayer) renderFurniture(engine);
  if (wasDecorate && scene?.room === 'interior') setMode(engine, 'decorate');
  else renderBar(engine);
  publish(engine);
  engine.save?.();
  return true;
}

export async function enterTreehouse(engine, at) {
  const spot = normalizeTreehouseAt(at);
  if (!spot || typeof engine?.homeTravel !== 'function') return false;
  const was = treeAt;
  treeAt = spot;
  lastTreeAt = spot;
  useHomeRoom('treehouse', spot.room);
  let res = null;
  try {
    res = await engine.homeTravel('teleport-inside', { door: TREEHOUSE_TEXT.label, throughDoor: true });
  } catch (err) {
    console.warn('[homes] treehouse', err?.message || err);
  }
  const ok = res === true || res?.ok === true;
  if (!ok) treeAt = was;
  else {
    // #1749: a treehouse bought before each came with its own set gets it the next time you go in.
    const homes = Number(engine.query?.('treehouseCount', engine)) || 1;
    if (homes > 1 && treehouseFurnish(engine, { homes }).length) engine.toast?.(TREEHOUSE_TEXT.furnished, 4200);
  }
  engine.setData?.('homeTreehouseLast', ok ? 'in' : `refused:${res?.reason || 'no'}`);
  return ok;
}

/**
 * The cabinet and trophy case Glitch's treehouse came with (js/treehouse.js TREEHOUSE_FURNISHINGS), into furniture
 * storage: a set for every treehouse you hold (`homes`; #1749: a second one came with none), so one of each only
 * while you have fewer than that anywhere at home. Past the first a set is given once (treehouseSets, saved), so
 * one got rid of stays gone. `place` also sets them out in the room (QA's furnished view). Returns the classes given.
 */
let treehouseSets = 0;
function treehouseFurnish(engine, { place = false, homes = 1 } = {}) {
  const room = treehouseDecor();
  const sets = Math.max(1, Math.floor(Number(homes)) || 1);
  const due = sets === 1 || treehouseSets < sets;
  const held = (cls) => (Number(houseDecor.storage?.[cls]) || 0) + homeRooms().reduce((n, r) => n + (r?.placed || []).filter((row) => row.classTsid === cls).length, 0);
  const given = [];
  for (const cls of TREEHOUSE_FURNISHINGS) {
    if (!due || held(cls) >= sets) continue;
    houseDecor.storage[cls] = (Number(houseDecor.storage[cls]) || 0) + 1;
    given.push(cls);
  }
  if (place) {
    for (const cls of TREEHOUSE_FURNISHINGS) {
      if (room.placed.some((row) => row.classTsid === cls) || !(Number(houseDecor.storage[cls]) > 0)) continue;
      placeFurniture(room, engine.inv, cls, { x: TREEHOUSE_FURNISHED_AT[cls] }, { from: 'storage' });
    }
  }
  treehouseSets = Math.max(treehouseSets, sets);
  if (given.length || place) engine.save?.();
  engine.setData?.('homeTreehouseFurnish', `${given.join(',')}${place ? ':placed' : ''}`);
  return given;
}

/**
 * Your treehouse is no longer yours (the QA clear): as apartmentGiveBack, its pieces back into furniture
 * storage (trophies with their case), what its cabinets held and the stacks on its deck (RH_HOME_TREE) into
 * a Moving Box that waits in your house; tried first on a copy and refused, nothing moved, on any
 * difference (#873). `keep` ({ street, lot, settings }: a sale, #1123 part 2) sets the room aside first, for a
 * rebuy within a game day (keepBuyback). Returns { ok, pieces, items } or { ok: false, refused, short, msg }.
 */
export function treehouseGiveBack(engine, { dryRun = false, copy = wholeStacks, keep = null, room = 0 } = {}) {
  const out = { pieces: 0, items: 0 };
  if (cleanRoomNo(room) !== homeRoomNo('treehouse')) {
    if (inTreehouse()) return { ...out, ok: false, refused: true, short: [], msg: TREEHOUSE_TEXT.clearRefused };
    useHomeRoom('treehouse', room);
    treeAt = null;
    lastTreeAt = null;
  }
  // Lane treeyard: what grows in its yard's garden comes back as the balcony's does (garden.js plotGivenBack).
  const grownStacks = [];
  if (treeCult) {
    const grown = {};
    for (const garden of Object.values(treeCult.gardens || {})) {
      for (const plot of Object.values(garden?.plots || {})) {
        const back = plotGivenBack(plot, garden?.gardenType);
        if (back) grown[back.classTsid] = (grown[back.classTsid] || 0) + back.count;
      }
    }
    for (const [cls, n] of Object.entries(grown)) grownStacks.push({ classTsid: cls, count: n });
  }
  const herdStacks = husbandryGiveBackStacks(engine, placeKey(TREEHOUSE_TSID));
  const rows = ownGroundRows(engine, placeKey(TREEHOUSE_TSID)).filter((r) => r && Number(r.count) > 0);
  const trial = treeDecor ? JSON.parse(JSON.stringify({ placed: treehouseDecor().placed, storage: houseDecor.storage || {}, styles: houseDecor.styles || {} })) : null;
  const lifted = trial ? liftApartmentDecor(trial, copy) : { stacks: [], pieces: 0, leaving: {}, storageIn: {} };
  const stacks = [...copy(grownStacks), ...copy(herdStacks), ...lifted.stacks, ...copy(rows)];
  const storageGot = {};
  for (const [cls, n] of Object.entries(trial?.storage || {})) {
    const d = (Number(n) || 0) - (Number(houseDecor.storage?.[cls]) || 0);
    if (d) storageGot[cls] = d;
  }
  const kept = stacks.length ? engine.query?.('movingBoxPack', { where: TREEHOUSE_TEXT.label, stacks, dryRun: true }, engine) : [];
  const arriving = stackCensus((Array.isArray(kept) ? kept : []).flatMap((box) => box?.items || []), { ...storageGot });
  const want = stackCensus([...grownStacks, ...herdStacks, ...rows], { ...lifted.leaving });
  for (const [cls, n] of Object.entries(lifted.storageIn)) want[cls] = (want[cls] || 0) + n;
  const short = [...censusShort(want, arriving), ...censusShort(arriving, want).map((r) => ({ ...r, extra: true }))];
  if (short.length) {
    engine.setData?.('homeTreehouseGiveBack', `refused:${short.map((r) => `${r.classTsid}${r.extra ? '+' : '-'}${r.missing}`).join(',')}`);
    return { ...out, ok: false, refused: true, short, msg: TREEHOUSE_TEXT.clearRefused };
  }
  if (dryRun) return { ...out, ok: true, pieces: lifted.pieces, items: stacks.length };
  // #1123 part 2: how it was set out and its walls, floor and ceiling, before anything moves.
  if (keep) keepBuyback(engine, 'treehouse', keep, treeDecor ? treehouseDecor() : null);
  if (treeDecor) out.pieces = liftApartmentDecor(treehouseDecor(), copy).pieces;
  if (treeCult) {
    treeCult = null;
    // Its Patches' plots and trees are the place's: the next treehouse's yard starts bare (as the balcony's).
    for (const id of ['patches', 'resource-nodes']) {
      const slot = engine.streetSlot?.(id, TREEHOUSE_TSID);
      if (slot && typeof slot === 'object') for (const k of Object.keys(slot)) delete slot[k];
    }
  }
  clearHusbandrySlot(engine, placeKey(TREEHOUSE_TSID));
  if (rows.length) {
    for (const r of rows) r.count = 0;
    pruneOwnGround(engine, placeKey(TREEHOUSE_TSID));
    engine.droppedItemsChanged?.();
  }
  out.items = stacks.length;
  if (stacks.length) engine.query?.('movingBoxPack', { where: TREEHOUSE_TEXT.label, stacks }, engine);
  treeDecor = null;
  treeAt = null;
  lastTreeAt = null;
  treeLive = false;
  engine.setData?.('homeTreehouseGiveBack', `${out.pieces}:${out.items}`);
  engine.save?.();
  return { ...out, ok: true };
}

/**
 * #1123 part 2 (ours, js/home-buyback.js): a home of `kind` sold: its snapshot set aside, replacing any of
 * that kind (`home` { street, lot, settings }; `room` its decor, none for a Quarter lot). Kept in the save.
 */
function keepBuyback(engine, kind, home, room = null) {
  const snap = homeBuybackSnapshot({ kind, street: home?.street, lot: home?.lot, at: Date.now(), room, settings: home?.settings });
  if (!snap) return null;
  buyback = { ...buyback, [kind]: snap };
  engine?.setData?.('homeBuyback', Object.keys(buyback).join(','));
  return snap;
}

/**
 * #1123 part 2: a home of `kind` bought ({ street, lot }). The same one, within a game day of its sale: its
 * room set out again from the Furniture tab (restoreBuybackRoom: what is no longer there is skipped), its
 * walls, floor and ceiling and its House Radio choice as they were; answers { settings, placed, skipped }
 * for the feature that sold it to put its settings back. Anything else (another home, a day gone, no
 * snapshot) answers null. Either way the snapshot of that kind is used up.
 */
function restoreBuyback(engine, kind, home) {
  const snap = buyback[kind];
  if (!snap) return null;
  const { [kind]: _, ...rest } = buyback;
  buyback = rest;
  engine?.setData?.('homeBuyback', Object.keys(buyback).join(','));
  if (!buybackDue(snap, home, Date.now())) return null;
  let res = { placed: [], skipped: [] };
  const kept = snap.room;
  if (kept && (kind === 'apartment' || kind === 'treehouse')) {
    useHomeRoom(kind, home?.room);
    const room = kind === 'apartment' ? apartmentDecor() : treehouseDecor();
    // Its looks, each checked as a swatch for that room (setHomeTexture refuses one it doesn't have).
    for (const k of ['floor', 'ceiling']) if (kept[k]) setHomeTexture(room, k, kept[k]);
    if (kept.wall) setHomeTexture(room, 'wall', kept.wall);
    (kept.walls || []).forEach((key, segment) => {
      if (key && room.walls?.[segment] !== key) setHomeTexture(room, 'wall', key, { segment });
    });
    if (kept.houseRadio) room.houseRadio = normalizeHouseRadio(kept.houseRadio);
    // #1715: the way out and the built-ins first, so a piece kept where the door once stood fits there again.
    if (kind === 'apartment' && kept.bogFixtures) room.bogFixtures = kept.bogFixtures;
    res = restoreBuybackRoom(room, kept);
  }
  engine?.setData?.('homeBuybackLast', `${kind}:${res.placed.length}:${res.skipped.length}`);
  engine?.save?.();
  return { settings: { ...(snap.settings || {}) }, placed: res.placed, skipped: res.skipped };
}

/** The style a Door draws in: the one the picker previews on it, else its own (G1137). */
function doorUpgradeId(item) {
  return upgradePreview?.id === item.id ? upgradePreview.upgradeId : item.upgradeId;
}

/** #1531: the style Change Style previews on a placed piece now, or null with none (furnitureView draws it). */
function previewedStyle(item) {
  return item && upgradePreview?.id === item.id ? String(upgradePreview.upgradeId || '') : null;
}

/** #1531: the style a placed piece shows: the previewed one while Change Style shows one, else its own. */
function shownStyle(item) {
  return carriedStyle({ own: item?.upgradeId || '', preview: previewedStyle(item) });
}

/**
 * The Door art for a placed Door on this floor (getDefaultUpgradeConfig / getUserConfig): the
 * role picks the frame inside its style (G1137: a restyled Door keeps showing up, down or
 * building a floor).
 */
function doorArtUrl(item, floor = houseFloorHere() ?? 0) {
  const key = doorArtKey(doorRole(floors, floor, item.id));
  const row = upgradeRow(DOOR_CLASS, doorUpgradeId(item));
  if (row?.doorArt) return row.doorArt[key] || row.art.path;
  const def = furnitureDef(DOOR_CLASS);
  return def?.doorArt?.[key] || def?.art?.path;
}

/** A Door target's art and size as it stands now (its style, or the one previewed on it). */
function dressDoorSprite(spr, item, floor) {
  spr.texture = textureFromUrl(doorArtUrl(item, floor));
  const art = pieceArt(DOOR_CLASS, doorUpgradeId(item));
  spr.width = art.w;
  spr.height = art.h;
}

/** After a restyle or a preview, the Door targets on this floor take their new art. */
function refreshDoorTargets(engine) {
  const floor = houseFloorHere();
  if (floor == null) return;
  for (const t of engine.interactables || []) {
    if (t.classId !== DOOR_CLASS || !t.sprite || t.sprite.destroyed) continue;
    const item = placedItem(decor, t.state?.doorId);
    if (!item) continue;
    dressDoorSprite(t.sprite, item, floor);
    // BUILDER: a Door being carried stays faint where it was, as any piece (renderFurniture).
    t.sprite.alpha = placing?.moveId === item.id ? 0.3 : 1;
  }
}

/** The Doors on this floor that do something (build a floor, lead up or down) are targets; their art is theirs. */
function spawnDoorTargets(engine) {
  const floor = houseFloorHere();
  if (floor == null) return;
  const { PIXI } = engine;
  for (const item of decor.placed) {
    if (item.classTsid !== DOOR_CLASS) continue;
    const role = doorRole(floors, floor, item.id);
    if (!role) continue;
    const spr = new PIXI.Sprite(textureFromUrl(doorArtUrl(item, floor)));
    anchorBottomCentre(spr, 'deco');
    dressDoorSprite(spr, item, floor);
    spr.x = roomX0() + item.x;
    spr.y = item.y;
    spr.zIndex = FURNITURE_Z - 1;
    engine.entityLayer.addChild(spr);
    const dest = doorDestination(floors, floor, item.id);
    engine.register({
      classId: DOOR_CLASS,
      featureId: HOMES_FEATURE_ID,
      label: 'Door',
      subtitle: role === 'pending' ? DOOR_TEXT.createTooltip : `${dest.dir === 'up' ? 'Up' : 'Down'} to the ${floorName(dest.floor)}`,
      sprite: spr,
      state: { doorId: item.id, floor },
    });
  }
}

function floorName(index) {
  return ['ground floor', 'second floor', 'third floor'][index] || `floor ${index + 1}`;
}

/** canPickup's hasInProgressJob: anything put into the pending Door's project yet. */
function doorJobStarted() {
  const jobId = doorJobId(floors);
  return Boolean(jobId && projectApi.registered(jobId) && projectApi.inProgress(jobId));
}

/** The pending Door's Build a New Floor project, registered with projectApi once its catalog is in. */
function registerDoorJob(engine) {
  const jobId = doorJobId(floors);
  if (!jobId) return Promise.resolve(false);
  return projectApi.ready().then(() => {
    if (doorJobId(floors) !== jobId) return false;
    if (projectApi.registered(jobId)) return true;
    const cls = projectApi.catalog()?.classes?.[DOOR_JOB_PHASES[0].classTsid];
    // #766: quest.js onJobStart priced the floor by the house (js/home-floors.js floorJobClass). A
    // project something was put into under the old 100 Planks keeps them.
    const got = projectApi.got(jobId);
    const legacy = (cls?.requirements || []).some((r) => (Number(got[r.id]) || 0) > 0);
    const phases = doorJobPhases(floors, houseDecor, { legacy });
    const own = legacy ? {} : { [phases[0].classTsid]: floorJobClass(floorCount(floors), houseDecor.wallSegments - 2, cls || {}) };
    return projectApi.register(jobId, {
      kind: 'restore',
      title: cls?.title || 'Build a New Floor',
      label: 'Your house',
      desc: cls?.desc || '',
      phases,
      classes: own,
      // A home project is sized for its owner: the source amounts.
      divisor: 1,
      rewardMultiplier: 1,
    }, {
      kicker: 'Your house',
      kindLabel: 'Home Project',
      // players/inc_jobs.js:471 says every type 5 job in a house (not is_public) is "in your yard".
      place: 'in your yard',
      iconUrl: 'assets/sprites/icons/furniture_door.webp',
      note: `When it is done your house has ${floorCount(floors) + 1} floors.`,
      target: () => (engine.interactables || []).find((t) => t.classId === DOOR_CLASS && t.state?.doorId === floors.pending?.id) || null,
      onDone: (eng) => finishFloor(eng, jobId),
    });
  });
}

/** onJobComplete -> homes_add_floor_at: the floor goes on, the Door now leads up. */
function finishFloor(engine, jobId) {
  // #766: a project started on the old 100 Planks (job_proto_door itself) built a Planks floor.
  const cls = projectApi.catalog()?.jobs?.[jobId]?.phases?.[0]?.classTsid;
  // Lane roofkeep: laid against the house as it stood before the floor (a save from before lays it now).
  layHomeStacks(engine);
  const res = addFloor(floors, houseDecor, { price: cls === DOOR_JOB_PHASES[0].classTsid ? FLOOR_PRICE_PLANKS : FLOOR_PRICE_GLITCH });
  if (!res.ok) return '';
  doorLast = `built:${res.floor}`;
  // Lane roofkeep: the old top floor's roof and attic stacks go up to the new top floor's attic.
  layHomeStacks(engine);
  engine.save();
  setTimeout(() => {
    projectApi.unregister(jobId, { dropRow: true });
    if (houseFloorHere() != null) engine.refreshHomeScene?.();
    publish(engine);
  }, 0);
  return `Your ${floorName(res.floor)} is ready: go up through the Door.`;
}

/** Through a Door: the other floor's room, standing at its Door. */
async function goToHouseFloor(engine, floor, x) {
  if (!houseFloorDecor(floor)) return false;
  const prevFloor = floors.at;
  const prevDoor = doorLast;
  floors.at = floor;
  floorArrivalX = Math.round(Number(x) || 0);
  doorLast = `went:${floor}`;
  const ok = await engine.enter(HOME_INTERIOR_TSID, {});
  if (!ok) {
    floors.at = prevFloor;
    floorArrivalX = null;
    doorLast = prevDoor;
    return false;
  }
  engine.save();
  engine.playSound?.('DOOR_OPEN', { volume: 0.5 });
  return true;
}

/** I745: a fall off the roof on its way down to the yard (one trip at a time). */
let roofFalling = false;

/** I745: where a fall off a taller house's roof comes into its yard, `houseX` the house's left end there. */
export function roofFallSpot(houseX) {
  return { x: Math.max(60, houseX - ROOF_FALL.out), y: ROOF_FALL.top };
}

/** I745: off the left end of your taller house's roof, you fall into its back yard, as off a one-floor house's. */
async function stepRoofFall(engine) {
  const p = engine.player;
  const room = scene?.background?.room;
  if (roofFalling || mode || !scene?.houseFloor || !p || !offUpperRoof(room, p.x, p.y)) return;
  roofFalling = true;
  const from = floors.at;
  floors.at = 0;
  floorArrivalX = null;
  const at = roofFallSpot(houseX0());
  let ok = false;
  try {
    // No card: a cut, as through a Door between floors.
    ok = await engine.enter(HOME_INTERIOR_TSID, { spawnX: at.x, spawnY: at.y });
  } finally {
    roofFalling = false;
  }
  if (ok) {
    Object.assign(engine.player, { vy: ROOF_FALL.vy, onGround: false });
    engine.save();
    engine.setData?.('roofFall', `${from}`);
    return;
  }
  // The way down was refused: back on the roof.
  floors.at = from;
  Object.assign(p, { x: ROOF_FALL.edge + ROOF_HATCH.edge, y: room.roofY, vx: 0, vy: 0, onGround: true });
}

/** #1364: drop through a hole on a Tower upper floor to the floor below at the same x. */
async function goToTowerFloor(engine, floor, x) {
  const idx = Math.floor(Number(floor));
  if (!Number.isInteger(idx) || idx < 0) return false;
  floorArrivalX = Math.round(Number(x) || 0);
  const ok = await towerApi.goToFloor(engine, idx, 'hole');
  if (!ok) floorArrivalX = null;
  return ok;
}

/** #669 / #1364: the holes in the floor you stand on (room x), [] on the ground floor, Tower lobby or outside. */
function holesHere() {
  if (!holeFloorHere()) return [];
  return floorHoles(decor.placed, furnitureSize);
}

/** #669 / #1364: cut the current floor's walk line around `hole` and track the active drop. */
function startHoleFall(engine, { kind, floor, hole, x, at, depth = 0, chained = false }) {
  const room = scene?.background?.room;
  const lines = scene?.background?.platformsScreen;
  const p = engine?.player;
  if (!lines || !p) return false;
  const x0 = roomX0();
  const cut = fallCut({ x1: x0 + hole.x1, x2: x0 + hole.x2 }, p.x);
  holeFall = {
    kind,
    from: floor,
    to: floor - 1,
    depth,
    chained,
    // The room's inner walls as keepInsideWalls keeps them (every floor is as wide as the others).
    walls: { left: (room?.innerLeft ?? 0) + 12, right: (room?.innerRight ?? interiorWidth(decor)) - 12 },
    x: null,
    at,
    lines: lines.slice(),
    entering: false,
  };
  lines.splice(0, lines.length, ...cutFloorLines(lines, cut.x1, cut.x2));
  p.onGround = false;
  holeLast = `${chained ? 'chaining' : 'falling'}:${kind === 'tower' ? 'tower:' : ''}${floor}@${Math.round(x)}`;
  publish(engine);
  return true;
}

/**
 * #669 / #1364 (ours): each frame in the house or Tower, walking onto a hole in an upper floor
 * (js/home-floor-holes.js FALL_THROUGH) cuts the walk line under you, so the avatar falls through
 * it with the game's own gravity; once the feet are under the floor, the floor below is entered
 * (goToHouseFloor / goToTowerFloor) and you come in through its ceiling at the same x, still falling.
 * If another fall-through rug sits aligned directly under the landing x, arriveFromFall chains straight
 * through to the next floor down.
 */
function stepHoleFall(engine, now) {
  const p = engine.player;
  if (!p || !scene || scene.room !== 'interior') return;
  if (holeScene !== scene) {
    holeScene = scene;
    holePrevX = null;
    holeFall = null;
    holeGraceId = null;
  }
  if (holeFall) {
    if (holeFall.entering) return;
    if (holeFall.at == null) holeFall.at = now;
    if (!fallDone({ feetY: p.y, floorY: GROUND_Y, elapsedMs: now - holeFall.at, maxMs: holeFall.chained ? FALL_CHAIN_MAX_MS : FALL_MAX_MS })) return;
    holeFall.entering = true;
    const fall = holeFall;
    // Where the feet are now (you may have drifted a little in the air), kept inside the walls.
    fall.x = landingX(toRoom(p).x, fall.walls);
    floorArrivalFall = { vy: Math.max(0, Number(p.vy) || 0), depth: (fall.depth || 0) + 1 };
    holeLast = `fell:${fall.kind === 'tower' ? 'tower:' : ''}${fall.from}->${fall.to}@${fall.x}`;
    const enterNext = fall.kind === 'tower' ? goToTowerFloor(engine, fall.to, fall.x) : goToHouseFloor(engine, fall.to, fall.x);
    enterNext.then((ok) => {
      if (ok) return;
      // The floor below could not be entered: the floor closes again under you.
      floorArrivalFall = null;
      holeLast = `failed:${fall.kind === 'tower' ? 'tower:' : ''}${fall.from}`;
      const lines = scene?.background?.platformsScreen;
      if (lines && fall.lines) lines.splice(0, lines.length, ...fall.lines);
      holeFall = null;
    });
    return;
  }
  const here = holeFloorHere();
  const x = toRoom(p).x;
  const prevX = holePrevX;
  holePrevX = x;
  if (!here) return;
  const holes = holesHere();
  const under = holeUnder(holes, x);
  if (prevX == null || mode || placing) {
    holeGraceId = under ? under.id : null;
  } else if (holeGraceId != null && (!under || under.id !== holeGraceId)) {
    holeGraceId = null;
  }
  const hole = fallCheck({
    floor: here.floor,
    editing: Boolean(mode || placing),
    busy: Boolean(engine.acting?.()),
    // #772: on the floor itself, not on a table or a bed standing over the hole.
    onGround: p.onGround === true && Math.abs(p.y - GROUND_Y) <= 2,
    prevX,
    x,
    vx: p.vx,
    holes,
    ignoreId: holeGraceId,
  });
  if (!hole) return;
  startHoleFall(engine, { kind: here.kind, floor: here.floor, hole, x, at: now, depth: 0, chained: false });
}

/** #669 / #1364: just in from a fall, the avatar comes in through the ceiling at its x and lands by gravity (or chains straight through an aligned hole). */
function arriveFromFall(engine) {
  const fall = floorArrivalFall;
  floorArrivalFall = null;
  const p = engine.player;
  if (!fall || !p) return;
  p.y = GROUND_Y - FALL_ARRIVE_ABOVE;
  p.vy = fall.vy;
  p.onGround = false;
  holeScene = scene;
  holePrevX = null;
  holeFall = null;
  holeGraceId = null;
  const here = holeFloorHere();
  if (!here) return;
  const x = toRoom(p).x;
  const depth = Math.max(1, Math.floor(Number(fall.depth) || 1));
  const hole = chainFallCheck({
    floor: here.floor,
    editing: Boolean(mode || placing),
    busy: Boolean(engine.acting?.()),
    x,
    holes: holesHere(),
    chainDepth: depth,
  });
  if (!hole) return;
  startHoleFall(engine, { kind: here.kind, floor: here.floor, hole, x, at: null, depth, chained: true });
}

function doorVerbs(target, engine) {
  const floor = target.state?.floor ?? 0;
  const role = doorRole(floors, floor, target.state?.doorId);
  // G1137: furniture_door.js verbs.upgrade (sort_on 53) / change_style (54), on your own Door.
  const style = doorStyleVerb(engine, target.state?.doorId);
  if (role === 'pending') {
    return [{ id: 'door_create', label: DOOR_TEXT.createLabel, sort: 55, enabled: true, reason: '', energy: 0, durationMs: 0, tooltip: DOOR_TEXT.createTooltip }, ...style];
  }
  const dest = doorDestination(floors, floor, target.state?.doorId);
  if (!dest) return style;
  return [{ id: 'door_go', label: dest.dir === 'up' ? 'Go up' : 'Go down', sort: 10, enabled: true, reason: '', energy: 0, durationMs: 0, tooltip: `To the ${floorName(dest.floor)}` }, ...style];
}

/** The Door's Upgrade / Change Style verb, in your own house outside Decoration Mode ([] otherwise). */
function doorStyleVerb(engine, doorId) {
  if (!engine || scene?.room !== 'interior' || mode) return [];
  const item = placedItem(decor, doorId);
  const row = item ? pieceStyleRow(engine, item) : null;
  if (!row) return [];
  return [{ id: `door_${row.id}`, label: row.label, sort: row.id === 'upgrade' ? 53 : 54, enabled: !row.disabled, reason: row.reason, energy: 0, durationMs: 0, tooltip: row.tip }];
}

function runDoorVerb(target, verbId, engine) {
  const floor = target.state?.floor ?? 0;
  if (verbId === 'door_create') {
    registerDoorJob(engine).then((ok) => {
      const jobId = doorJobId(floors);
      if (!ok || !jobId || !projectApi.open(engine, jobId)) engine.toast('The project is not ready yet. Try again in a moment.');
    });
    return true;
  }
  if (verbId === 'door_go') {
    const dest = doorDestination(floors, floor, target.state?.doorId);
    if (dest) goToHouseFloor(engine, dest.floor, dest.x);
    return true;
  }
  if (verbId === 'door_upgrade' || verbId === 'door_change_style') {
    openUpgradeFor(engine, target.state?.doorId);
    return true;
  }
  return false;
}

/**
 * location.js:72-74 onPlayerEnter: butler_hint_counters visited_my_house counts
 * each time you enter your own house (any way in: the door, /house, from the
 * Tower). A rebuild of the room you are already in is not a visit.
 */
/** QA &housevisits=N (a fresh game runs no restore, so init reads it too). */
function qaHouseVisits(engine) {
  const raw = engine?.param?.('housevisits');
  const n = raw == null || raw === '' ? NaN : Number(raw);
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : null;
}

export function countHouseVisit(engine, roomKey) {
  const fresh = roomKey !== lastHomeRoom;
  lastHomeRoom = roomKey;
  if (!fresh || roomKey !== 'house') return;
  houseVisits += 1;
  engine.setData?.('homeHouseVisits', String(houseVisits));
  engine.save?.();
}

function homeScene(room, engine) {
  // G796: the house's Customize window is for the street it stands on.
  if (room !== 'street' && housePickerOpen()) closeHousePicker();
  const ctx = engine.homeContext?.() || {};
  const style = ctx.style || 'meadow';
  // Your apartment (js/apartment.js): its door brought you in (enterApartment); the house's door,
  // the Home button and every way to the home street leave it.
  if (room !== 'interior') {
    aptAt = null;
    aptLive = false;
    setBogApartment(false);
    // Your treehouse (js/treehouse.js) likewise: its door brought you in (enterTreehouse).
    treeAt = null;
    treeLive = false;
  }
  // QA &homeapt=1 (with &homedemo=interior): inside an apartment (240 Gregarious Towers) once, its
  // balcony's bed included; &homeapt=balcony (or =herb) also seeds a Patch (an herb garden) in its free
  // spot and opens Cultivate.
  if (room === 'interior' && !aptDemoDone && engine.param?.('homeapt')) {
    aptDemoDone = true;
    const homeAptParam = String(engine.param('homeapt') || '').trim().toLowerCase();
    // #1572: &homeapt=bog5 opens the fifth layout, Downstairs Den (Austin 2026-12-19, Explainer dec-19-afternoon-check call 9).
    const bogMatch = homeAptParam.match(/^(?:bog([12345])?|froughtful)$/);
    const bogDemo = Boolean(bogMatch);
    const bogLot = bogMatch?.[1] === '2' ? 201 : bogMatch?.[1] === '3' ? 303 : 101;
    aptAt = normalizeApartmentAt(bogDemo
      ? { street: FROUGHTFUL_VILLA_TSID, lot: bogLot, label: `${bogLot} Froughtful Villa Apartments`, hall: 'Froughtful Villa Apartments' }
      : { street: 'GDOBRNDMU2V2Q34', lot: 240, label: '240 Gregarious Towers', hall: 'Gregarious Towers, floor 2' });
    if (bogDemo && bogMatch?.[1] && !engine.param?.('bogstyle')) {
      const demoStyle = { 1: 'twin', 2: 'stacked', 3: 'grand', 4: 'loft', 5: 'den' }[bogMatch[1]] || 'twin';
      setBogApartmentLayout(apartmentDecor(), demoStyle);
    }
    // QA &homeaptstyle=<wall>,<floor>,<ceiling> (any may be empty; &homeaptseg=<n> papers that segment only):
    // the apartment's style (js/apartment-style.js, #854), as Decorate's swatch tabs set it.
    const look = String(engine.param('homeaptstyle') || '').split(',');
    const seg = engine.param('homeaptseg');
    ['wall', 'floor', 'ceiling'].forEach((kind, i) => {
      if (look[i]) setHomeTexture(apartmentDecor(), kind, look[i], kind === 'wall' && seg != null ? { segment: Number(seg) } : {});
    });
    // QA (I571) &homeaptpod=<podId>:<wall>,<floor>,<ceiling> (with a Bog &homeapt): one pod's own look, as
    // Decorate's "This room" sets it, in the layout shown (e.g. &homeapt=bog5&homeaptpod=downstairs:red_brick,,).
    const podLook = String(engine.param('homeaptpod') || '');
    if (bogDemo && podLook.includes(':')) {
      const [podId, keys] = podLook.split(':');
      const layout = resolveBogStyle(apartmentDecor(), aptAt, engine.param?.('bogstyle') || null);
      String(keys || '').split(',').forEach((key, i) => {
        if (key) setBogPodTexture(apartmentDecor(), layout, podId, ['wall', 'floor', 'ceiling'][i], key);
      });
    }
    const seedProto = { balcony: 'proto_patch', herb: 'proto_herb_garden_small' }[engine.param('homeapt')];
    if (seedProto) {
      const st = balconyCult();
      const free = BALCONY_BED.spots.find((sp) => !st.items.some((r) => r.rx === sp.x));
      if (free) cultivate(st, { level: 60, imagination: 1e9 }, seedProto, free.x, { now: Date.now() });
      setTimeout(() => { if (inApartment() && !mode) setMode(engine, 'cultivate'); }, 1200);
    }
  }
  if (room === 'interior' && aptAt) {
    towerApi.clearFloor();
    floors.at = 0;
    floorArrivalX = null;
    useHomeRoom('apartment', aptAt.room);
    return apartmentScene(engine);
  }
  if (room === 'interior' && treeAt) {
    setBogApartment(false);
    towerApi.clearFloor();
    floors.at = 0;
    floorArrivalX = null;
    useHomeRoom('treehouse', treeAt.room);
    return treehouseScene(engine);
  }
  setBogApartment(false);
  const floor = room === 'interior' ? towerApi.currentFloor() : null;
  countHouseVisit(engine, floor != null ? 'tower' : room === 'interior' ? 'house' : 'street');
  if (floor != null) return towerFloorScene(engine, floor);
  // QA (#1081): &homehouse in the house too, so its roof top is the style asked for (&homedemo=interior).
  if (room === 'interior') qaHouse(engine);
  // Lane roofkeep: the house's stacks lie on the house as it stands now (a style kept, a floor built).
  if (room === 'interior') layHomeStacks(engine);
  decor = houseDecor;
  if (room !== 'interior') {
    towerApi.clearFloor();
    floors.at = 0;
    floorArrivalX = null;
  }
  if (room === 'interior') {
    if (floors.at > 0 && houseFloorDecor(floors.at)) return houseFloorScene(engine, floors.at);
    floors.at = 0;
    const arriveX = floorArrivalX;
    floorArrivalX = null;
    if (!decor.starterKit) {
      grantStarterKit(decor);
      arrangeStarterRoom(decor);
      engine.save();
    }
    // The back yard left of the house (G135): the room starts at its width.
    syncHouseShift(engine);
    keepStacksInHouse(engine);
    qaYardStyle(engine);
    qaRockFlags(engine);
    const background = interiorBackground(engine, { yard: true, upstairs: 'own' });
    const x0 = background.houseX;
    const roomW = interiorWidth(decor);
    const width = x0 + roomW;
    return {
      width,
      groundY: GROUND_Y,
      background,
      spawnFor(opts = {}) {
        if (opts.arrive === 'exact' && Number.isFinite(opts.spawnX)) {
          return Math.max(60, Math.min(width - 80, opts.spawnX + (opts.shift || 0)));
        }
        // Down a Door from the floor above: at that Door.
        if (Number.isFinite(arriveX)) return x0 + arriveX;
        // &homex= is room x (negative: in the back yard).
        if (opts.arrive !== 'door' && homeX(engine) != null) return x0 + homeX(engine);
        if (opts.arrive !== 'door' && engine.param('homeyarddemo')) return Math.max(60, x0 - 330);
        if (opts.arrive !== 'door' && engine.param('homedemo') === 'decorate') return x0 + Math.round(roomW * 0.48);
        return x0 + interiorDoorX() - 80;
      },
      spawnTargets() {
        // #1064, R34: the house says it is the house (place 'house'); every other interior (a Tower floor,
        // an upper floor, the apartment, the treehouse, any home added later) is not, whatever it lacks.
        scene = { room, place: 'house', background, furnitureLayer: null, furnitureFrontLayer: null, ghost: null, markers: null };
        lastWallX = null;
        const out = spawnInteriorTargets(engine);
        spawnDoorTargets(engine);
        return out;
      },
      enter() {
        // Furniture is placed in room x.
        const layers = addFurnitureLayers(engine, x0);
        scene.furnitureLayer = layers.back;
        scene.furnitureFrontLayer = layers.front;
        renderFurniture(engine);
        spawnCultivations(engine, backCult);
        afterEnter(engine);
      },
    };
  }
  liftOldStreetSave(engine);
  syncStreetShift(engine);
  qaStreetStyle(engine);
  qaRockFlags(engine);
  qaHouse(engine);
  // G796: the house as it stands (a save from before it moves to its style's original).
  // Austin 2026-12-04/05: your Quarter lot's house when it is your picked house style (shownOwnHouse).
  // The Staff plaque (js/staff-plaque.js): online, the site says your own houses say Staff (groddle/v1/me).
  const background = streetBackground(engine, shownStreetStyle(engine), engine.homeContext?.().house ? shownOwnHouse(engine) : style, { staff: ownStaffPlaque(engine), architect: ownArchitectPlaque(engine) });
  const layout = homeStreetLayout(cult);
  // Lane roofkeep: what lay on the house before it changed lies on it now (before the street settles them).
  layHomeStacks(engine);
  const streetSettled = settleHomeStreetSave(engine, background.platformsScreen);
  return {
    width: layout.width,
    // renderHomeScene sets the world's GROUND_Y (engine.groundY) from this.
    groundY: STREET_GROUND_Y,
    background,
    spawnFor(opts = {}) {
      if (opts.arrive === 'exact' && Number.isFinite(opts.spawnX)) {
        return Math.max(60, Math.min(layout.width - 60, opts.spawnX + (opts.shift || 0)));
      }
      const fromTower = towerApi.takeArrivalX();
      if (Number.isFinite(fromTower)) return Math.max(60, Math.min(layout.width - 60, fromTower));
      if (opts.arrive === 'door') return background.houseDoorX + 70;
      if (homeX(engine) != null) return layout.houseX + homeX(engine);
      if (engine.param('homedemo') === 'cultivate') return layout.houseX - 260;
      return layout.lotLeft + 130;
    },
    spawnTargets() {
      scene = { room, place: 'street', background, ghost: null, markers: null };
      return spawnStreetTargets(engine);
    },
    enter() {
      // R57: the stacks settled onto the ground are saved there (and drawn there already).
      if (streetSettled) engine.droppedItemsChanged?.();
      spawnCultivations(engine);
      afterEnter(engine);
      publishHouse(engine);
      // QA &housepanel=customize: the house's Customize window, once.
      if (engine.param?.('housepanel') === 'customize' && !housePanelDemoDone) {
        housePanelDemoDone = true;
        openHouseCustomize(engine);
      }
    },
  };
}

function afterEnter(engine) {
  bindPointer(engine);
  arriveFromFall(engine);
  // #470: at home a pack stack may go into a Storage Display Box without Decorate (R9: every home drop target).
  wireDropTargets(engine);
  if ((mode === 'decorate' && scene.room !== 'interior') || (mode === 'cultivate' && !inYard())) {
    mode = null;
    placing = null;
    selected = null;
  }
  if (placing) makeGhost(engine);
  // ARRANGE: a rebuilt scene (a cultivation nudged, the yard redrawn) keeps its grid.
  drawArrangeGridNow(engine);
  renderBar(engine);
  renderStyleDialog(engine);
  houseRoofHatch(engine);
  publish(engine);
  demoSetup(engine);
}

/** The roof hatch's target in a house (js/roof-hatch.js). */
const HOUSE_HATCH_CLASS = 'house_roof_hatch';

/**
 * PURE-ish (#1008): where the hatch sits in a house room (room px), or null: houseHatchX over the room's
 * Doors, its front door (the ground floor's) and its ceiling pieces.
 */
function houseHatchRoomX({ floor, floors, decorState }) {
  const width = interiorWidth(decorState);
  const avoidX = decorState.placed.filter((item) => item.classTsid === DOOR_CLASS || item.slot === 'ceiling').map((item) => item.x);
  if (floor === 0) avoidX.push(width - 84);
  return houseHatchX({ floor, floors, width, avoidX });
}

/**
 * #1008 (Austin 2026-12-05; ours, inventions roof-hatch): the small hatch in the ceiling of your flat-roofed
 * house's top floor (a one-floor house's ground floor), its way out onto the house's own roof on the street.
 */
function syncHouseRoofHatchTexture(engine) {
  const ceiling = decor?.ceiling || '';
  const spr = scene?.hatchSprite;
  if (spr && !spr.destroyed) {
    const hires = (engine?.resolution || 1) > 1.5;
    spr.texture = textureFromUrl(roofHatchUrl(ceiling, hires));
  }
  towerApi.syncHatchTexture?.(engine, ceiling);
}

function houseRoofHatch(engine) {
  let x = null;
  const floor = houseFloorHere();
  if (floor != null) x = houseHatchRoomX({ floor, floors: floorCount(floors), decorState: decor });
  engine.setData?.('houseHatch', x == null ? '' : String(Math.round(roomX0() + x)));
  if (scene) scene.hatchSprite = null;
  if (x == null) return;
  const sprite = drawRoofHatch(engine, { x: roomX0() + x, groundY: GROUND_Y, ceiling: decor?.ceiling || '' });
  if (scene) scene.hatchSprite = sprite;
  engine.register({ classId: HOUSE_HATCH_CLASS, featureId: HOMES_FEATURE_ID, label: ROOF_HATCH_TEXT.label, subtitle: ROOF_HATCH_TEXT.house, sprite, state: {} });
}

/**
 * #1081: through a one-floor house's hatch onto its own roof, straight over the hatch, in the same room (the yard
 * is under its left end; online the place is the same, so everyone in the house sees you up there). False when
 * the room stands no roof. Shared with the visitor's hatch (neighbours-mp-feature.js).
 */
export function climbOntoHouseRoof(engine, hatchX) {
  const at = interiorRoofExit(engine.platforms, hatchX);
  const p = engine.player;
  if (!at || !p) return false;
  Object.assign(p, { x: at.x, y: at.y, vx: 0, vy: 0, onGround: true });
  engine.playSound?.('DOOR_OPEN', { volume: 0.35 });
  engine.setData?.('roofHatchOut', `${at.x},${at.y}`);
  return true;
}

/** Through the house's hatch: onto its roof on your home street, placed there before the street is drawn. */
async function climbOutOfHouse(engine) {
  const at = roofHatchExit(houseLines(shownOwnHouse(engine), homeStreetLayout(cult).houseX, STREET_GROUND_Y), 0.5);
  if (!at) return false;
  engine.playSound?.('DOOR_OPEN', { volume: 0.35 });
  const ok = await engine.enter(HOME_STREET_TSID, { pol: { type: 'exterior' }, spawnX: at.x, spawnY: at.y });
  if (ok) engine.setData?.('roofHatchOut', `${at.x},${at.y}`);
  return ok;
}

// ---------------------------------------------------------------------------
// The whole home as one picture (G1284, js/home-shot.js, js/home-shot-render.js)
// ---------------------------------------------------------------------------

/**
 * One floor the player is not on, drawn from what the home keeps (a container in that floor's
 * room coordinates, the house's left at x0 as in its own scene): the walls, floor and ceiling
 * (drawRoomShell), the furniture in its order, the Doors with their art for that floor, the
 * front door on the ground floor, a Tower's elevator, exit and Workbench, and the owner's own
 * stacks kept for that floor (engine.drawOwnStacks), and online what lies there for everyone (#846:
 * the site's list of my floors, drops-mp-feature homeShotDrops, shotGroundStacks). Players on a floor
 * nobody here stands on are not known to this page, so they are not drawn.
 */
function floorShotContainer(engine, { floorDecor, x0 = 0, yard = false, construction = false, towerFloor = null, houseFloor = null, dropTsid = '', shell: withShell = true, kept = true }) {
  const { PIXI } = engine;
  const root = new PIXI.Container();
  root.sortableChildren = true;
  const shim = Object.create(engine, { entityLayer: { value: root } });
  const keep = decor;
  try {
    decor = floorDecor;
    let room = null;
    // #808: the floor above seen from below has its shell drawn already (roomPieces `above`).
    // #1304: still resolve room geometry for a house floor so shotGroundStacks includes
    // home-attic-floor (y=153) and shared attic stacks stay in the attic instead of settling onto floor y=620.
    const roofWalk = houseFloor != null && floorRoofWalk(engine, houseFloor);
    if (!withShell) {
      if (houseFloor != null) room = shellRoom({ yard, construction, roofWalk }, engine);
    } else if (yard) {
      // The ground floor opens onto the back yard: its landscape shows through the way out, as in the scene.
      const bg = interiorBackground(engine, { yard: true });
      bg.zIndex = -1000;
      root.addChild(bg);
      const top = room0Top(floorDecor);
      bg.updateParallax?.(x0, top.y, top.w, top.h);
      ({ room } = bg);
    } else {
      const shell = new PIXI.Container();
      shell.x = x0;
      shell.zIndex = -1000;
      root.addChild(shell);
      room = drawRoomShell(engine, shell, { yard, construction, roofWalk });
    }
    const back = new PIXI.Container();
    const front = new PIXI.Container();
    back.sortableChildren = true;
    front.sortableChildren = true;
    back.label = 'home-furniture';
    front.label = 'home-furniture-front';
    back.x = x0;
    front.x = x0;
    back.zIndex = FURNITURE_Z;
    front.zIndex = FURNITURE_FRONT_Z;
    root.addChild(back, front);
    const layers = { back, front };
    const ordered = renderOrder(floorDecor);
    setBandSlots(layers, ordered);
    ordered.forEach((item, i) => {
      if (houseFloor != null && item.classTsid === DOOR_CLASS && doorRole(floors, houseFloor, item.id)) {
        const spr = new PIXI.Sprite(textureFromUrl(doorArtUrl(item, houseFloor)));
        anchorBottomCentre(spr, 'deco');
        dressDoorSprite(spr, item, houseFloor);
        spr.x = x0 + item.x;
        spr.y = item.y;
        spr.zIndex = FURNITURE_Z - 1;
        root.addChild(spr);
        return;
      }
      const view = furnitureView(PIXI, item);
      view.zIndex = i;
      furnitureHolder(layers, item).addChild(view);
    });
    if (houseFloor === 0 && room?.door) {
      const door = new PIXI.Sprite(textureFromUrl(pieceUrl(room.door.piece, wantsHiresPieces(engine))));
      anchorBottomCentre(door, 'deco');
      door.width = room.door.w;
      door.height = room.door.h;
      door.x = x0 + room.door.x;
      door.y = room.door.y;
      door.zIndex = 8;
      root.addChild(door);
    }
    if (towerFloor != null) {
      drawTowerElevator(shim, { floor: towerFloor, groundY: GROUND_Y });
      if (towerFloor === 0) drawTowerExit(shim, { doorX: TOWER_GEO.exitX, groundY: GROUND_Y });
      if (construction) drawTowerBench(shim, { groundY: GROUND_Y });
    }
    // #808: `kept` false on a visit, where the save's own stacks, machines and bot are the visitor's, not the owner's.
    if (!kept) return root;
    if (dropTsid) engine.drawOwnStacks?.(dropTsid, root);
    // #846: online, what lies on that floor for everyone too (the site's list, read before the picture:
    // drops-mp-feature homeShotDrops); a house's ground floor keeps its x from the house's left end.
    const where = towerFloor != null ? { room: 'tower', floor: towerFloor } : houseFloor != null ? { room: 'interior', floor: houseFloor } : null;
    const shared = where ? engine.query?.('homeShotDrops', where, engine) : null;
    if (Array.isArray(shared) && shared.length) {
      engine.drawStacks?.(shotGroundStacks(shared, { decor: floorDecor, room, x0, dx: where.room === 'interior' && where.floor === 0 ? x0 : 0 }), root);
    }
    // G1290 (#669): the machines and the Crafty Bot that floor keeps, from the saved home (#846: online
    // the machines from the site's list, read before the picture: home-shot-render prepareHomeShot).
    const place = towerFloor != null ? towerPlace(towerFloor) : houseFloor != null ? housePlace(houseFloor) : '';
    if (place) engine.query?.('drawHomeShotMachines', place, root, x0, engine);
    if (houseFloor != null) engine.query?.('drawHomeShotBot', houseFloor, root, INTERIOR.floorY, engine);
    else if (towerFloor != null) engine.query?.('drawHomeShotBot', towerFloor, root, INTERIOR.floorY, engine, 'tower');
    return root;
  } finally {
    decor = keep;
  }
}

/** The view a whole-house picture's ground floor is seen through (its room's width and height), for the yard's parallax. */
function room0Top(state) {
  const room = roomPieces(state, { floorY: INTERIOR.floorY, leftOpen: true, above: floorAbove(floors, houseDecor, state) });
  return { y: room.top, w: room.width, h: room.bottom - room.top };
}

/** A Tower floor's decor as the home keeps it (towerFloorDecor without adding a row for a floor never visited). */
function towerShotDecor(index) {
  const slice = towerDecor[index] || createHomeDecorState({
    wall: TOWER_CONFIG.START_TEXTURE_WALL,
    floor: TOWER_CONFIG.START_TEXTURE_FLOOR,
    ceiling: TOWER_CONFIG.START_TEXTURE_CEILING,
    wallSegments: TOWER_GEO.wallSegments,
    layout: 'tower',
    starterKit: true,
  });
  return { ...slice, wallSegments: TOWER_GEO.wallSegments, layout: 'tower', storage: houseDecor.storage, styles: houseDecor.styles || {} };
}

/** A floor's band in the stacked picture: its room's top, foot, bound and storey (home-wallpaper.js roomPieces). */
function floorBand(index, state, opts = {}) {
  const room = roomPieces(state, { floorY: INTERIOR.floorY, construction: Boolean(opts.construction), leftOpen: Boolean(opts.yard), above: floorAbove(floors, houseDecor, state) });
  return { index, top: room.top, bottom: room.bottom, frameTop: room.frameTop, bound: room.bound, pitch: room.pitch, width: room.width };
}

/**
 * PURE (given the home): the place a whole-home picture shows (js/home-shot-render.js), or null.
 * `kind` 'house', 'tower', 'street', 'treehouse' or 'apartment' (null: where the player stands). The house: every floor,
 * ground floor first, the floor the player stands on live; the Tower the same (with the floor
 * going up while a new one is built); the street: the whole home street.
 */
export function homeShotSource(engine, kind = null) {
  const here = !scene ? null : scene.room === 'street' ? 'street' : scene.tower != null ? 'tower' : inTreehouse() ? 'treehouse' : inApartment() ? 'apartment' : 'house';
  const want = kind || here;
  if (!want || !engine?.PIXI) return null;
  if (want === 'street') return here === 'street' ? { kind: 'street' } : null;
  // #1240: the treehouse (room, landing, steps, yard) and the apartment (room, balcony) are each one
  // place drawn live, only from inside it (they were drawn as the house's floors, none of them live).
  if (want === 'treehouse') return here === 'treehouse' ? { kind: 'treehouse', frame: treehouseShotFrame() } : null;
  if (want === 'apartment') return here === 'apartment' ? { kind: 'apartment', frame: inBogApartment() ? bogApartmentShotFrame() : apartmentShotFrame() } : null;
  if (want === 'tower') {
    const t = towerApi.state?.();
    if (!t?.built) return null;
    const count = Math.max(1, Math.floor(Number(t.floors) || 1));
    const total = t.expanding ? count + 1 : count;
    const live = here === 'tower' ? towerApi.currentFloor() : null;
    const out = [];
    for (let i = 0; i < total; i += 1) {
      const construction = i === count;
      const state = construction ? constructionDecor() : towerShotDecor(i);
      const band = floorBand(i, state, { construction });
      if (i === live) out.push({ ...band, x0: 0, live: true });
      else out.push({ ...band, x0: 0, build: () => floorShotContainer(engine, { floorDecor: state, construction, towerFloor: i, dropTsid: towerDropTsid(i) }) });
    }
    return { kind: 'tower', width: out[0].width, floors: out };
  }
  const count = floorCount(floors);
  const live = here === 'house' ? houseFloorHere() : null;
  const x0 = houseX0();
  const out = [];
  for (let i = 0; i < count; i += 1) {
    const state = i === 0 ? houseDecor : houseFloorDecor(i);
    if (!state) continue;
    const yard = i === 0;
    const band = floorBand(i, state, { yard });
    const fx0 = i === 0 ? x0 : 0;
    if (i === live) out.push({ ...band, x0: fx0, live: true });
    else out.push({ ...band, x0: fx0, build: () => floorShotContainer(engine, { floorDecor: state, x0: fx0, yard, houseFloor: i, dropTsid: i === 0 ? HOME_INTERIOR_TSID : `${HOUSE_FLOOR_DROP_PREFIX}${i}` }) });
  }
  if (!out.length) return null;
  return { kind: 'house', width: out[0].width, floors: out };
}

/**
 * Glitch refreshed the home's picture after decorating (HandOfDecorator.as 952), a house change
 * (ChassisManager.as 552) and cultivation (CultManager.as 201): TSFrontController.saveHomeImg.
 * Here features/profiles-feature.js hears it (homePictureStale) and takes the profile's home
 * street picture and layout again at its next settled moment there.
 */
function homePictureStale(engine, why) {
  engine?.query?.('homePictureStale', why, engine);
}

/**
 * #913: the room changed in a way the corner map's change key (positions) cannot see: a swatch, a
 * flip, a new style, Decoration Mode ending. As Glitch's HandOfDecorator maybeResnapMiniMap
 * (915-931 -> TSFrontController.resnapMiniMap); features/street-minimap-feature.js answers it.
 */
function resnapMiniMap(engine, why) {
  engine?.query?.('resnapMiniMap', why, engine);
}

// ---------------------------------------------------------------------------
// The House Radio (#782, js/house-radio.js; features/vine-radio-feature.js plays it)
// ---------------------------------------------------------------------------

/** The House Radio's saved state, on the ground floor's decor (shared by the whole house): what is owned (`count`) and the house's choice. */
function houseRadioState() {
  return normalizeHouseRadio(houseDecor.houseRadio);
}

/** #995: a room's own House Radio choice (kept with it), owned as the house's says. */
function roomRadioState(room) {
  const { count, ...own } = normalizeHouseRadio({ ...(room?.houseRadio || {}), owned: houseRadioState().owned });
  return own;
}

/** #995: your apartment's House Radio choice. */
const aptRadioState = () => roomRadioState(aptDecor);

/** Lane treehome1206: your treehouse's House Radio choice. */
const treeRadioState = () => roomRadioState(treeDecor);

/**
 * #995: the places a House Radio may stand, one in each (no cap on how many are owned): each place's
 * name, whether the room shown now is in it, and whether one stands there. A new home adds its row.
 */
function houseRadioPlaces() {
  return [
    { place: 'apartment', here: inApartment(), standing: houseRadioInApartment() },
    { place: 'treehouse', here: inTreehouse(), standing: houseRadioInTreehouse() },
    { place: 'house', here: !inApartment() && !inTreehouse(), standing: houseRadioInHouse() },
    // R99: each of your other apartments and treehouses is a place of its own.
    ...otherRoomList().filter((r) => r.decor).map((r) => ({ place: r.kind, here: false, standing: houseRadioPlaced([r.decor]) })),
  ];
}

/** #995: why the House Radio can't be placed in the room shown now (a Tower floor; one stands in this place already), or ''. */
function houseRadioRefusalHere() {
  const here = houseRadioPlaces().find((p) => p.here);
  return houseRadioPlaceRefusal({ tower: inTower(), standingHere: Boolean(here?.standing) });
}

/** #995: how many are owned, how many stand (one a place at most), and how many wait in furniture storage. */
function houseRadioCounts() {
  const standing = houseRadioPlaces().filter((p) => p.standing).length;
  return { owned: houseRadioCount(houseDecor.houseRadio), standing, stored: Math.max(0, Math.floor(Number(houseDecor.storage?.[HOUSE_RADIO_CLASS]) || 0)) };
}

/** Does the House Radio stand on any house floor (not counting storage)? */
function houseRadioInHouse() {
  return houseRadioPlaced([houseDecor, ...(floors.upper || [])]);
}

/** #995: does it stand in your apartment? */
function houseRadioInApartment() {
  return Boolean(aptDecor) && houseRadioPlaced([aptDecor]);
}

/** Lane treehome1206: does it stand in your treehouse? */
function houseRadioInTreehouse() {
  return Boolean(treeDecor) && houseRadioPlaced([treeDecor]);
}

/** Does it stand anywhere it plays (the house, your apartment or your treehouse), not in storage? */
function houseRadioStands() {
  return houseRadioInHouse() || houseRadioInApartment() || houseRadioInTreehouse() || houseRadioPlaced(otherRoomDecors());
}

/** The House Radio standing on the floor shown now: { item, view, x (world), y }, or null. */
function houseRadioPieceHere() {
  if (!scene || scene.room !== 'interior' || inTower()) return null;
  const item = decor.placed.find((row) => row.classTsid === HOUSE_RADIO_CLASS);
  if (!item) return null;
  const view = scene.furnitureViews?.get(item.id) || null;
  return { item, view, x: item.x + roomX0(), y: item.y };
}

/**
 * Buys the House Radio (the Vine Radio's Choose music row): the price from the purse, as a paid
 * furniture style is (saveFurnitureUpgrade: in multiplayer the save write carries the lower purse,
 * a loss the site's ledger always accepts), and one piece into the house's furniture storage.
 */
function buyHouseRadio(engine) {
  const st = houseRadioState();
  const vineOwned = ownsRadio(engine);
  const purse = Number(engine.pc?.currants) || 0;
  // #995: an owner may buy another (HOUSE_RADIO_MORE_PRICE), as many as they like.
  const count = houseRadioCount(st);
  const check = houseRadioBuyCheck({ vineOwned, owned: st.owned, count, currants: purse });
  if (!check.ok) {
    if (check.text) engine.toast?.(check.text, 2600);
    return { ok: false, reason: check.reason };
  }
  engine.pc.currants = Math.max(0, purse - check.price);
  noteCurrants(engine.pc, -check.price, 'home', { c: HOUSE_RADIO_CLASS, n: 1 });
  houseDecor.houseRadio = normalizeHouseRadio({ ...st, owned: true, count: count + 1 });
  houseDecor.storage[HOUSE_RADIO_CLASS] = (Math.floor(Number(houseDecor.storage[HOUSE_RADIO_CLASS])) || 0) + 1;
  engine.playSound?.('PURCHASE_ITEM', { volume: 0.55 });
  engine.pushActivity?.(check.more ? HOUSE_RADIO_TEXT.anotherBoughtLine(check.price) : HOUSE_RADIO_TEXT.boughtLine(check.price));
  engine.updateHud?.();
  engine.save?.();
  publish(engine);
  return { ok: true };
}

/** "Go home and decorate": into the house's ground floor, Decoration Mode open on the radios. */
async function decorateHouseRadio(engine) {
  const home = engine.homeContext?.() || {};
  if (!home.owned) return false;
  if (!(scene?.room === 'interior' && !inTower())) {
    floors.at = 0;
    floorArrivalX = null;
    const went = await engine.enter?.(HOME_INTERIOR_TSID, {});
    if (went === false) return false;
  }
  if (!scene || scene.room !== 'interior' || inTower()) return false;
  trayFilter = 'radios';
  tab = 'furniture';
  setMode(engine, 'decorate');
  return true;
}

/**
 * G1225 (#647) / #1321: pure walkable animal bounds for split home scenes ({ left, wall, yardFloorY, roomLeft? }),
 * or null outside one (Tower floors, upper house floors, home street, public streets).
 * - House ground floor (`RH_HOME_INT` / `MPH_<id>_IN`): back yard 0..x0+8 at y=680.
 * - Treehouse (`RH_HOME_TREE` / `MPH_<id>_TREE`): hanging yard -1860..390 at y=960 (elevated deck roomLeft=150),
 *   Ground treehouse yard -1860..0 at y=620 (floor-level).
 * - Apartment (`RH_HOME_APT` / `MPH_<id>_APT`): balcony 200..608 at y=650 (keeps animals off open air left of 200
 *   and outside the apartment doorway wall).
 */
export function homeAnimalBoundsFor(tsid, { houseX0 = 0, inHouseGround = false, groundTreehouse = treehouseGroundHere(), bogApartment = isBogApartmentHere() } = {}) {
  if (tsid === HOME_INTERIOR_TSID) {
    if (!inHouseGround || !(houseX0 > 0)) return null;
    return { left: 0, wall: houseX0 + YARD_WALL_DX, yardFloorY: BACK_YARD_GROUND_Y };
  }
  if (tsid === TREEHOUSE_TSID) {
    const Y = treehouseYard(groundTreehouse);
    return {
      left: Y.left,
      wall: Y.right,
      yardFloorY: Y.floorY,
      ...(groundTreehouse ? {} : { roomLeft: TREEHOUSE.walkLeft }),
    };
  }
  if (tsid === APARTMENT_TSID) {
    return bogApartment
      ? { left: BOG_APARTMENT.cellar.left, wall: BOG_APARTMENT.cellar.right, yardFloorY: BOG_APARTMENT.cellar.floorY }
      : { left: APARTMENT.walkLeft, wall: APARTMENT.x0 + YARD_WALL_DX, yardFloorY: APARTMENT.balcony.y };
  }
  const visit = readVisitScene(tsid);
  if (!visit) return null;
  if (visit.room === 'treehouse') {
    const Y = treehouseYard(groundTreehouse);
    return {
      left: Y.left,
      wall: Y.right,
      yardFloorY: Y.floorY,
      ...(groundTreehouse ? {} : { roomLeft: TREEHOUSE.walkLeft }),
    };
  }
  if (visit.room === 'apartment') {
    return bogApartment
      ? { left: BOG_APARTMENT.cellar.left, wall: BOG_APARTMENT.cellar.right, yardFloorY: BOG_APARTMENT.cellar.floorY }
      : { left: APARTMENT.walkLeft, wall: APARTMENT.x0 + YARD_WALL_DX, yardFloorY: APARTMENT.balcony.y };
  }
  if (visit.room === 'interior' && visit.floor === 0 && houseX0 > 0) {
    return { left: 0, wall: houseX0 + YARD_WALL_DX, yardFloorY: BACK_YARD_GROUND_Y };
  }
  return null;
}

/** G1225 (#647) / #1321: the world x of the animal barrier wall for `tsid`, or null. PURE. */
export function homeAnimalWallFor(tsid, opts = {}) {
  return homeAnimalBoundsFor(tsid, opts)?.wall ?? null;
}

function homeAnimalBoundsFrom(engine) {
  if (!engine) return null;
  const tsid = engine.streetTsid;
  const houseX0 = tsid === HOME_INTERIOR_TSID
    ? roomX0()
    : Number(engine.query?.('homeVisitHere', engine)?.roomX) || 0;
  return homeAnimalBoundsFor(tsid, {
    houseX0,
    inHouseGround: inHouse(),
    groundTreehouse: treehouseGroundHere(),
    bogApartment: isBogApartmentHere(),
  });
}

// ---------------------------------------------------------------------------
// Feature
// ---------------------------------------------------------------------------

export const homesFeature = {
  id: HOMES_FEATURE_ID,

  /** game.js spawnDroppedItemStack: #1185, a stack on a shelf inside a piece drawn inside its opening (clipShelfStack). No answer, so later features still dress it. */
  dressDroppedStack(spr, stack, engine) {
    clipShelfStack(engine, spr, stack);
    return null;
  },

  init(engine) {
    // QA (ARRANGE): homeArrange's actions on this page (solo, or online on a developer's machine: exposeQA).
    exposeQA('groddleHomeArrange', (action, ...args) => homesFeature.homeArrange(action, ...args, engine));
    ensureFurnitureItems();
    towerApi.connect(towerBridge);
    houseVisits = qaHouseVisits(engine) ?? houseVisits;
    // QA (G1284, solo too): &homeshotdemo=1 gives window.groddleWholeShot(kind?): the whole house,
    // Tower or street drawn as the camera's option draws it ({ url (JPEG), w, h, floors, scale }); nothing is sent.
    if (engine.param?.('homeshotdemo') && typeof window !== 'undefined') {
      window.groddleWholeShot = async (kind = null, opts = {}) => {
        const shot = await renderHomeLocation(engine, { kind, resolution: engine.renderer?.resolution || 1, ...opts });
        if (!shot?.canvas) return null;
        const url = shot.canvas.toDataURL('image/jpeg', 0.9);
        engine.setData?.('homeWholeShot', `${shot.kind}:${shot.floors}:${shot.w}x${shot.h}`);
        return { url, w: shot.w, h: shot.h, floors: shot.floors, scale: shot.scale, kind: shot.kind, placeW: shot.placeW, placeH: shot.placeH };
      };
    }
    // QA (home demos only): window.groddleHomeStyle(key) redraws the street in that style, free.
    if (engine.param?.('homedemo') && typeof window !== 'undefined') {
      // Inside the house a GSJS interior key redraws the back yard instead.
      window.groddleHomeStyle = (key) => {
        if (inHouse() && YARD_STYLE_BY_KEY[key]?.built) {
          yardStyle = key;
          yardPreview = null;
        } else if (STREET_STYLE_BY_KEY[key]?.built) {
          streetStyle = key;
          stylePreview = null;
        } else return false;
        engine.refreshHomeScene?.();
        publish(engine);
        return true;
      };
    }
    // QA (BUILDER; DECOITEMS: always, read-only, so the online two-player checks can find a shelf):
    // window.groddleHomePiece(id | classTsid) is a placed piece's client rect ({ id, left, top, right,
    // bottom }), with where a pack item rests on it, and whether it is drawn (#1232).
    if (typeof window !== 'undefined') {
      window.groddleHomePiece = (key) => {
        const item = decor.placed.find((row) => row.id === Number(key)) || decor.placed.find((row) => row.classTsid === key);
        if (!item || !scene) return null;
        const b = furnitureBounds(item);
        const a = clientPoint(engine, b.x + roomX0(), b.y);
        const z = clientPoint(engine, b.x + b.w + roomX0(), b.y + b.h);
        const top = surfaceHeight(item.classTsid, item.upgradeId) ? clientPoint(engine, item.x + roomX0(), item.y - surfaceHeight(item.classTsid, item.upgradeId)) : null;
        // #1232: drawn = its view and every holder above it are shown and not culled (game.js cullEntities).
        let drawn = false;
        for (let node = scene.furnitureViews?.get(item.id) || null; node; node = node.parent) {
          if (node.destroyed || node.visible === false || node.culled) break;
          if (!node.parent) drawn = true;
        }
        return a && z ? { id: item.id, left: a.x, top: a.y, right: z.x, bottom: z.y, surfaceY: top?.y ?? null, x0: roomX0(), x: item.x, y: item.y, surface: surfaceHeight(item.classTsid, item.upgradeId), drawn } : null;
      };
    }
    // QA (G1285, home demos and house files): window.groddleHomeFloor(n, x) walks through to house floor n
    // (0 the ground floor), standing at room x; the whole house's floors in turn for a comparison render.
    if ((engine.param?.('homedemo') || engine.param?.('housefile')) && typeof window !== 'undefined') {
      window.groddleHomeFloor = (floor, x) => goToHouseFloor(engine, Math.max(0, Math.floor(Number(floor) || 0)), x);
    }
    if (engine.param?.('homedemo') && typeof window !== 'undefined') {
      // QA: window.groddleHomeRock() lists the rock's verbs; (verbId) runs one; ('house_sign') opens HouseSignDialog.
      window.groddleHomeRock = (verbId) => {
        if (!rockTarget || rockTarget.sprite?.destroyed) return null;
        if (!verbId) return magicRockVerbs(rockTarget, engine).map((v) => v.id);
        // G232: houses_upgrade_start, the branch talk to never reaches in play.
        if (verbId === 'house_sign') return openHouseSign(engine);
        const out = runRockVerb(rockTarget, verbId, engine);
        publish(engine);
        return out;
      };
    }
    publish(engine);
  },

  save() {
    const apartments = roomsSaved('apartment');
    const treehouses = roomsSaved('treehouse');
    // Tower floors share the house's furniture storage; it is saved once, with the house.
    return {
      decor: houseDecor,
      cult,
      towerDecor: towerDecor.map(({ storage, styles, ...rest }) => rest),
      // G153: the floors above the ground floor, their Doors, and the floor you are on.
      floors: { ...floors, upper: floors.upper.map(({ storage, styles, ...rest }) => rest) },
      // Your apartment's furniture (js/apartment.js; storage is the house's), and where you are in it.
      // Its balcony's bed (BALCONY_BED) rides with it, so a visitor let in sees it (the site sends `apartment` whole).
      // #995: and the apartment's House Radio choice (its own), which a visitor let into the apartment reads.
      // R99: room 0 where the one room always was, the rooms of your other apartments beside it by number.
      ...(apartments.first ? { apartment: apartments.first } : {}),
      apartmentRooms: apartments.rest,
      ...(aptAt ? { apartmentAt: aptAt } : {}),
      // Your treehouse's furniture (js/treehouse.js; storage is the house's) and where you are in it (solo only).
      // Lane treehome1206: and its House Radio choice (its own), as the apartment's.
      // Lane treeyard: and its garden yard (TREE_YARD_BED), so a visitor let in sees its garden (the site sends `treehouse` whole).
      ...(treehouses.first ? { treehouse: treehouses.first } : {}),
      treehouseRooms: treehouses.rest,
      ...(treehouseSets > 1 ? { treehouseSets } : {}),
      ...(treeAt ? { treehouseAt: treeAt } : {}),
      // #1123 part 2: the last sale of each kind, for a rebuy within a game day (a stale one is not saved).
      ...((() => {
        const live = normalizeBuyback(buyback, Date.now());
        return Object.keys(live).length ? { buyback: live } : {};
      })()),
      streetGround: savedStreetGround,
      houseVisits,
      streetStyle,
      // G135: the back yard, its style, and the house x the indoor stacks were saved against.
      backYard: backCult,
      yardStyle,
      ...(ownedStreetStyles.length ? { ownedStreetStyles: [...ownedStreetStyles] } : {}),
      ...(ownedYardStyles.length ? { ownedYardStyles: [...ownedYardStyles] } : {}),
      houseX: savedHouseX ?? houseX0(),
      // G226: pc.magic_rock, and the street's house x (left expansions move what stands there).
      magicRock: rockFlags,
      streetHouseX: savedStreetHouseX ?? homeStreetLayout(cult).houseX,
      // Lane roofkeep: the house the stacks lie against (and online the shared ones, per place).
      ...(laid ? { roofLaid: laid } : {}),
      ...(sharedLaid ? { roofShared: sharedLaid } : {}),
      // G232: the game day the rock's iMG was handed over (cultivation_img_rewards).
      rockImgDay,
      // G1285: the house file the house was laid from (a practice copy's only).
      ...(houseFileFrom ? { houseFile: houseFileFrom } : {}),
    };
  },

  restore(slice, engine) {
    // butler_hint_counters visited_my_house (QA: &housevisits=N).
    houseVisits = qaHouseVisits(engine) ?? Math.max(0, Math.floor(Number(slice?.houseVisits) || 0));
    lastHomeRoom = null;
    const ground = Number(slice?.streetGround);
    savedStreetGround = !slice ? STREET_GROUND_Y : Number.isFinite(ground) ? ground : OLD_STREET_GROUND_Y;
    houseDecor = normalizeHomeDecorState({ ...(slice?.decor || {}), yardDoor: true });
    decor = houseDecor;
    cult = normalizeCultivationState(slice?.cult || {});
    streetStyle = STREET_STYLE_BY_KEY[slice?.streetStyle]?.built ? slice.streetStyle : null;
    ownedStreetStyles = normalizeOwnedStyles(slice?.ownedStreetStyles, streetStyle, false);
    // Saves from before the back yard: a 5-segment yard, the starting style, and indoor stacks at house x 0.
    backCult = createBackYardState(slice?.backYard || {});
    yardStyle = YARD_STYLE_BY_KEY[slice?.yardStyle]?.built ? slice.yardStyle : null;
    ownedYardStyles = normalizeOwnedStyles(slice?.ownedYardStyles, yardStyle, true);
    yardPreview = null;
    const hx = Number(slice?.houseX);
    savedHouseX = !slice ? null : Number.isFinite(hx) ? hx : 0;
    rockFlags = normalizeRockFlags(slice?.magicRock);
    rockTarget = null;
    rockImgDay = typeof slice?.rockImgDay === 'string' ? slice.rockImgDay : null;
    // Saves from before G226: nothing to move until the street grows again.
    const sx = Number(slice?.streetHouseX);
    savedStreetHouseX = slice?.streetHouseX != null && Number.isFinite(sx) ? sx : null;
    floors = createFloorsState(slice?.floors || {}, houseDecor);
    laid = normalizeLaid(slice?.roofLaid);
    sharedLaid = normalizeSharedLaid(slice?.roofShared);
    houseTrying = false;
    houseTryBase = null;
    houseFileFrom = typeof slice?.houseFile === 'string' && slice.houseFile ? slice.houseFile.slice(0, 2048) : null;
    floorArrivalX = null;
    floorArrivalFall = null;
    holeFall = null;
    holeScene = null;
    holePrevX = null;
    holeGraceId = null;
    holeLast = '';
    doorLast = '';
    aptAt = normalizeApartmentAt(slice?.apartmentAt);
    lastAptAt = aptAt;
    const restoreBogStyle = aptAt?.street
      ? (isBogApartmentStreet(aptAt.street) ? resolveBogStyle(aptAt.room ? slice?.apartmentRooms?.[aptAt.room] : slice?.apartment, aptAt) : false)
      : null;
    ({ decor: aptDecor, cult: aptCult, bog: bogCult } = restoreRooms('apartment', slice, aptAt, restoreBogStyle));
    aptLive = false;
    // Your treehouse (js/treehouse.js; online since 2026-12-06, the site keeps who holds it): its room, kept
    // with the house's furniture storage, and where you are in it.
    treeAt = normalizeTreehouseAt(slice?.treehouseAt);
    ({ decor: treeDecor, cult: treeCult } = restoreRooms('treehouse', slice, treeAt));
    lastTreeAt = treeAt;
    treehouseSets = Math.min(HOME_ROOM_MAX + 1, Math.max(0, Math.floor(Number(slice?.treehouseSets)) || 0));
    treeLive = false;
    // #1123 part 2: a sale's snapshot, while its game day lasts.
    buyback = normalizeBuyback(slice?.buyback, Date.now());
    towerDecor = (Array.isArray(slice?.towerDecor) ? slice.towerDecor : [])
      .slice(0, TOWER_CONFIG.MAX_FLOORS)
      .map((row) => normalizeHomeDecorState({ ...row, wallSegments: TOWER_GEO.wallSegments, layout: 'tower', starterKit: true }));
    // #876 (Austin 2026-12-01: "Move them all to storage once, like Glitch"; furniture_migrate_trophies):
    // trophies a save holds in the pack count go to furniture storage, count for count, on every load.
    const moved = moveTrophiesToStorage(engine?.inv, houseDecor.storage);
    engine?.setData?.('trophiesMoved', Object.values(moved).reduce((a, n) => a + n, 0));
  },

  /** renderHomeScene: the scene for 'interior' or 'street'. */
  homeScene(room, engine) {
    return homeScene(room, engine);
  },

  /**
   * game.js engine.enter: prepare the exact home room requested by `tsid` and `opts`
   * (RH_HOME_EXT, RH_HOME_INT with optional homeFloor/towerFloor/homePlace, RH_HOME_APT,
   * RH_HOME_TREE) so returning to a home after a refused join lands back in that room.
   */
  prepareHomePlace(tsid, opts = {}, engine = null) {
    if (tsid === HOME_STREET_TSID) return true;
    if (tsid === APARTMENT_TSID) {
      const spot = aptAt || lastAptAt || normalizeApartmentAt(engine?.query?.('apartmentShortcut', engine));
      if (!spot) return false;
      aptAt = spot;
      lastAptAt = spot;
      useHomeRoom('apartment', spot.room);
      treeAt = null;
      treeLive = false;
      towerApi.clearFloor();
      floors.at = 0;
      return true;
    }
    if (tsid === TREEHOUSE_TSID) {
      const spot = treeAt || lastTreeAt || normalizeTreehouseAt(engine?.query?.('treehouseDoorSpot', engine));
      if (!spot) return false;
      treeAt = spot;
      lastTreeAt = spot;
      useHomeRoom('treehouse', spot.room);
      aptAt = null;
      aptLive = false;
      towerApi.clearFloor();
      floors.at = 0;
      return true;
    }
    if (tsid === HOME_INTERIOR_TSID) {
      if (Number.isInteger(opts?.towerFloor)) {
        aptAt = null;
        aptLive = false;
        treeAt = null;
        treeLive = false;
        floors.at = 0;
        return towerApi.restoreFloor(opts.towerFloor);
      }
      if (Number.isInteger(opts?.homeFloor)) {
        aptAt = null;
        aptLive = false;
        treeAt = null;
        treeLive = false;
        towerApi.clearFloor();
        floors.at = opts.homeFloor > 0 && houseFloorDecor(opts.homeFloor) ? opts.homeFloor : 0;
        return true;
      }
      if (opts?.homePlace === 'house') {
        aptAt = null;
        aptLive = false;
        treeAt = null;
        treeLive = false;
        towerApi.clearFloor();
        floors.at = 0;
        return true;
      }
    }
    return true;
  },

  /** game.js homeRoomLabel: the loading card's name for your apartment ("240 Gregarious Towers") or treehouse, else null. */
  homeRoomLabel(room) {
    if (room === 'interior' && aptAt) return aptAt.label || APARTMENT_ROOM_TEXT.fallbackLabel;
    return room === 'interior' && treeAt ? TREEHOUSE_TEXT.label : null;
  },

  /** features/treehouse-feature.js: through your treehouse's door ({ street, x, label }); resolves true once in. */
  enterTreehouse(at, engine) {
    return enterTreehouse(engine, at);
  },

  /** game.js teleportHome: the treehouse you stand in ({ street, x, label }: its door's street), else null. */
  treehouseHere() {
    return inTreehouse() && treeAt ? { ...treeAt } : null;
  },

  /** game.js teleportHome from your treehouse: the house's 'interior' is the house again. */
  leaveTreehouseForHome() {
    treeAt = null;
    treeLive = false;
    return true;
  },

  /** features/treehouse-feature.js (QA): its cabinet and trophy case into storage (and set out: `place`). */
  treehouseFurnish(opts, engine) {
    return treehouseFurnish(engine, opts || {});
  },

  /** features/treehouse-feature.js (QA clear): the treehouse's furniture home, as apartmentGiveBack. */
  treehouseGiveBack(engine, opts = {}) {
    return treehouseGiveBack(engine, opts);
  },

  /** #854 (features/balcony-jump-feature.js): the hall floor of the apartment you stand in (its tsid), else null. */
  apartmentHallHere() {
    return inApartment() && aptAt?.street ? aptAt.street : null;
  },

  /** #865 (game.js homeFromApartment): the apartment you stand in ({ street, lot, label, hall }), else null. */
  apartmentHere() {
    return inApartment() && aptAt ? { ...aptAt } : null;
  },

  /**
   * #865: out of your apartment for your home (game.js homeFromApartment): the house's 'interior'
   * is the house again. game.js keeps where the apartment is as home's way back (js/homes.js).
   */
  leaveApartmentForHome() {
    aptAt = null;
    aptLive = false;
    setBogApartment(false);
  },

  /** #865: back into your apartment from home (game.js backToApartment): its 'interior' is the apartment again. */
  returnToApartment(at) {
    const spot = normalizeApartmentAt(at);
    if (!spot) return false;
    aptAt = spot;
    lastAptAt = spot;
    useHomeRoom('apartment', spot.room);
    return true;
  },

  /** features/quarter-feature.js: your apartment is no longer yours; its furniture comes home ({ pieces, items }). */
  homeApartmentGiveBack(engine, opts = {}) {
    return apartmentGiveBack(engine, opts);
  },

  /**
   * #1123 part 2: features/quarter-feature.js, a Quarter lot sold ({ kind: 'lot', street, lot, settings }): its
   * settings set aside for a rebuy within a game day. An apartment's and a treehouse's are set aside by their
   * give-back (`keep`), with the room.
   */
  homeBuybackKeep(engine, { kind, street, lot, settings } = {}) {
    if (kind !== 'lot') return null;
    return keepBuyback(engine, kind, { street, lot, settings });
  },

  /**
   * #1123 part 2: features/quarter-feature.js and treehouse-feature.js, a home bought ({ kind, street, lot }):
   * the same one within a game day of its sale comes back as it was ({ settings, placed, skipped }), else null.
   */
  homeBuybackRestore(engine, { kind, street, lot, room = 0 } = {}) {
    return restoreBuyback(engine, kind, { street, lot, room });
  },

  /**
   * Moving house (js/home-move.js), before the address changes: an apartment in a Bottletree whose layout was never
   * picked draws the one its door number gives (resolveBogStyle), so that layout is written down first and the
   * furniture stays in the rooms it stands in whatever the new number.
   */
  homeMoveReady(engine, { kind, street, lot, room = 0 } = {}) {
    if (kind !== 'apartment' || !isBogApartmentStreet(street)) return false;
    if (!inApartment()) useHomeRoom('apartment', room);
    if (!aptDecor || aptDecor.bogLayout) return false;
    aptDecor.bogLayout = resolveBogStyle(aptDecor, { street, lot });
    engine?.save?.();
    return true;
  },

  /** Moved: the way out of the room is the new door; nothing in it is touched. */
  homeMoved(engine, { kind } = {}) {
    if (kind === 'apartment' && !inApartment()) { aptAt = null; lastAptAt = null; }
    if (kind === 'treehouse' && !inTreehouse()) { treeAt = null; lastTreeAt = null; }
    engine?.save?.();
  },

  /** features/quarter-feature.js: through your apartment door ({ street, lot, label, hall }); resolves true once in. */
  enterApartment(at, engine) {
    return enterApartment(engine, at);
  },

  /**
   * #1731: Up at the top of a Fen apartment's exit ladder is the way out, by itself, as through its hatch (game.js
   * updateLadderTopSignposts). Not while decorating; null for any other ladder.
   */
  leaveByLadderTop(wall, engine) {
    if (!inBogApartment() || mode === 'decorate') return null;
    const spec = bogStyleSpec(bogLayoutHere(), decor?.bogFixtures);
    if (!spec.door?.ceilingExit) return null;
    const exit = spec.ladders.find((l) => l.x === spec.door.x);
    if (!exit || exit.id !== wall?.id) return null;
    return homesFeature.runVerb({ classId: 'apartment_door' }, 'apartment_leave', engine) === true;
  },

  /** #661: renderHomeScene's music: the street style you have now (Change Style changes it). */
  homeStreetStyle(engine) {
    return currentStreetStyle(engine);
  },

  onStreetClear(engine) {
    clearLampTargets(engine);
    dropHungOnPiece();
    closeUpgradePicker(true);
    releaseCameraLook(engine);
    if (drag?.loose) {
      // G369: you can walk out through a door with a piece in hand; it stays where it was.
      drag = null;
      placing = null;
      lastClient = null;
    }
    destroyGhost();
    scene = null;
    rockTarget = null;
    rockBubbled = false;
    rockBubble = null;
    drag = null;
    packDrag = null;
    stackCarry = null;
    hoverId = null;
    if (ui) {
      // A folded tray stays folded through the rebuild (a placement, a move or a removal in
      // Cultivate refreshes the scene); leaving the mode or the home opens it again (renderBar).
      ui.builder.render(null, { keepFold: true });
      ui.modes.hidden = true;
      if (ui.sign) ui.sign.hidden = true;
      // #687: an expansion rebuilds the room in place; the expand dialog comes back with it (onTick).
      if (ui.expand) ui.expand.hidden = true;
    }
    expandDrawn = '';
  },

  onStreetEnter(street, engine) {
    // #1046: the window opened on your Quarter lot is for that lot's street.
    if (houseAway && housePickerOpen()) closeHousePicker();
    // Ordinary streets: no home scene, so the mode bar must be gone.
    if (!engine.homeContext?.().inHome) {
      if (housePickerOpen()) closeHousePicker();
      lastHomeRoom = null;
      // Back in the hall (or anywhere): no longer in your apartment.
      if (aptLive) {
        aptAt = null;
        aptLive = false;
        setBogApartment(false);
      }
      // Out by your treehouse's door: no longer in it.
      if (treeLive) {
        treeAt = null;
        treeLive = false;
        engine.setData?.('homeTreehouse', '');
      }
      stylePreview = null;
      stylePick = null;
      if (ui?.styles) ui.styles.hidden = true;
      closeHouseExpandDialog(engine);
      mode = null;
      placing = null;
      selected = null;
      renderBar(engine);
    }
  },

  /** G369: a piece with a menu of its own (a cabinet, a box) offers its style there; the row as a verb. */
  pieceStyleVerb(id, engine) {
    const item = scene?.room === 'interior' && !mode ? placedItem(decor, id) : null;
    const row = item ? pieceStyleRow(engine, item) : null;
    return row ? { id: row.id, label: row.label, sort: 56, tooltip: row.tip, enabled: !row.disabled, reason: row.reason, energy: 0, durationMs: 0 } : null;
  },

  /** Opens that style picker. */
  openPieceStyle(id, engine) {
    return openUpgradeFor(engine, id);
  },

  /** #1152: a piece with a menu of its own (a Storage Display Box) offers its light rows there, as verbs; #1189: and a Camp Fire Pit's yard row. */
  pieceLightVerbs(id, engine) {
    const item = scene?.room === 'interior' && !mode ? placedItem(decor, id) : null;
    return item ? [...pieceLightRows(engine, item), ...pieceYardRows(engine, item)].map((row, i) => ({ id: row.id, label: row.label, sort: 57 + i, tooltip: row.tip, enabled: !row.disabled, reason: row.reason || '', energy: 0, durationMs: 0 })) : [];
  },

  /** Runs one of those: true when it was a light verb. */
  runPieceLightVerb(id, verbId, engine) {
    if (verbId === LIGHT_VERB) return openLightPicker(engine, id), true;
    if (verbId === LIGHT_TOGGLE_VERB) return toggleLightFor(engine, id), true;
    if (verbId === UNDER_LIGHT_VERB) return toggleUnderLightFor(engine, id), true;
    if (verbId === FIRE_VERB) return toggleFireFor(engine, id), true;
    if (verbId === YARD_VERB) return carryYardPiece(engine, id, !isYardPiece(placedItem(decor, id))), true;
    return false;
  },

  /** #1342 (I495): purchase Conceal Bare Bulb (Electrical Work) for 500 currants in a standard apartment. */
  buyElectricalWork(engine) {
    return buyApartmentElectricalWorkFor(engine);
  },

  /** #1896: the brightness (0 Off to 1 Full) of the lights your apartment came with, as the wall switch's Brightness sets it. */
  setBuiltInLight(engine, level) {
    return setBuiltInLightFor(engine, level);
  },

  /** #1342 (I495): free hide/show toggle for the apartment's bare ceiling lightbulb once electrical work is owned. */
  toggleBareBulb(engine, hidden = null) {
    return toggleApartmentBareBulbFor(engine, hidden);
  },

  /** Free hide/show toggle for Froughtful Villa Bog Apartment stock fixtures ('rugs' | 'lights' | 'logs' | 'sign' | 'shelves' | 'charms'). */
  toggleBogStockFixture(kind, engine, hidden = null) {
    return toggleBogStockFixtureFor(engine, kind, hidden);
  },

  /** #1572: hide or show one Bog pod's stock lights (the pod you stand in when `podId` is null). */
  toggleBogPodLights(podId, engine, hidden = null) {
    return toggleBogPodLightsFor(engine, podId ?? bogLightPodHere(engine), hidden);
  },

  /** #1715: the way out of your Bog apartment ('door' | 'ladder'), for the layout shown. */
  setBogExit(exit, engine) {
    return setBogExitFor(engine, exit);
  },

  /** #1715: a built-in thing ('door' | 'switch' | 'light:<id>' | 'shelf:<id>') moved, its middle at world (x, y). */
  moveBuiltin(key, x, y, engine) {
    return moveBuiltin(engine, key, x, y);
  },

  /** #1356 (I500): toggle or set "Quiet finished decor" on the current room. */
  setQuietDecor(on, engine) {
    return toggleQuietDecorFor(engine, on);
  },

  /** #1380 (I507): cycle or set diagonal angle (-1 | 0 | 1) on a placed room divider screen. */
  anglePiece(id, angle, engine) {
    const bogOpt = inBogApartment()
    ? { bogStyle: scene?.bogStyle || activeBogStyleNow() }
    : (inApartment() ? { bogStyle: false } : null);
    const res = angleFurniture(decor, id, angle, bogOpt);
    if (res.ok && engine) {
      renderFurniture(engine);
      if (mode) renderBar(engine);
      engine.save?.();
    }
    return res;
  },

  /** I510: toggle or set Landscape / Portrait orientation on a placed Snap Photo Frame. */
  orientSnapFrame(id, orientation, engine) {
    const bogOpt = inBogApartment()
    ? { bogStyle: scene?.bogStyle || activeBogStyleNow() }
    : (inApartment() ? { bogStyle: false } : null);
    const res = toggleSnapFrameOrientation(decor, id, orientation, bogOpt);
    if (res.ok && engine) {
      renderFurniture(engine);
      if (mode) renderBar(engine);
      engine.save?.();
    }
    return res;
  },

  /** #1173: light (true), put out (false) or switch (null) the fire of the Fireplace `id` in the room on show. Owner only. */
  toggleFire(id, engine, on = null) {
    return toggleFireFor(engine, id, on);
  },

  /** Pack furniture: place it straight from the pack while inside the house. */
  packVerbs(classTsid, engine) {
    // G264: homestreet_ticket.js 29-42, the ticket's "use" is always disabled in the pack.
    if (classTsid === HOME_TICKET_CLASS) {
      if (countItem(engine.inv, HOME_TICKET_CLASS) < 1) return [];
      return [{ id: 'use', label: 'Use', enabled: false, reason: HOME_TICKET.useReason }];
    }
    // items/wine_of_the_dead.js verbs.pour (sort_on 54).
    if (classTsid === WOTD) {
      if (countItem(engine.inv, WOTD) < 1) return [];
      const home = engine.homeContext?.() || {};
      return [pourButton(pourConditions({ canCultivate: home.inHome && home.owned, target: pourTargetHere(engine) }))];
    }
    // #960: a made Trophy Case is furniture from the pack too (js/trophy-case-styles.js); lights1212:
    // so is the Glitchmas Tree keepsake, its words saying it goes in with Decorate.
    const keepsake = classTsid === KEEPSAKE_CLASS;
    if (!FURNITURE_CATALOG[classTsid] && classTsid !== MADE_CASE && classTsid !== REFRIGERATOR_CLASS && !keepsake) return [];
    if (keepsake && countItem(engine.inv, KEEPSAKE_CLASS) < 1) return [];
    const inside = scene?.room === 'interior' && !scene.construction;
    return [{
      id: 'place_furniture',
      label: 'Place in house',
      enabled: inside,
      reason: inside ? '' : keepsake ? KEEPSAKE_TEXT.placeAway : 'Go inside your house to place furniture.',
      tooltip: keepsake ? KEEPSAKE_TEXT.placeTip : 'Choose a spot in your house for it',
      primary: true,
    }];
  },

  runPackVerb(classTsid, verbId, engine) {
    if (classTsid === WOTD && verbId === 'pour') {
      const row = countItem(engine.inv, WOTD) > 0 ? pourTargetHere(engine) : null;
      if (!row) engine.toast(WOTD_TEXT.nothingHere, 2600);
      else confirmPour(engine, row);
      return true;
    }
    if (verbId !== 'place_furniture' || !(FURNITURE_CATALOG[classTsid] || classTsid === MADE_CASE || classTsid === REFRIGERATOR_CLASS || classTsid === KEEPSAKE_CLASS) || scene?.room !== 'interior' || scene.construction) return false;
    if (mode !== 'decorate') setMode(engine, 'decorate');
    beginPlacing(engine, classTsid, 'pack');
    return true;
  },

  onTick(dtMs, now, engine) {
    tickPourOverlay();
    // I394: animated furniture styles on the one clock (reduced motion keeps the still, and lite graphics for all but a fire, #1898).
    setFurnitureAnimLite(engine.canvas?.dataset?.liteMemory === '1');
    tickFurnitureAnims(now, { screen: engine.renderer?.screen || null, resolution: engine.resolution || 1 });
    // I440: the Firebog House's flames on the same clock (reduced motion and lite graphics keep them still).
    tickHouseFlames(now, { screen: engine.renderer?.screen || null });
    globalThis.groddleHouseFlames ||= houseFlamesState;
    // I766, I417: chimney smoke and lit windows, on every street with homes.
    tickHomeFronts(now, engine);
    globalThis.groddleHomeFronts ||= homeFrontsState;
    if (!scene) return;
    syncModesAir(engine, now);
    rockImgBubble(engine);
    if (scene.room === 'street') {
      syncStreetRock(engine);
      wearFromNodes(engine, now);
    } else {
      if (inHouse()) wearFromNodes(engine, now);
      keepInsideWalls(engine);
      stepHoleFall(engine, now);
      stepRoofFall(engine);
      syncDynamicFurnitureDepth(engine);
      syncHungOnPiece(engine);
      interiorCameraLook(engine, dtMs);
    }
    if (mode) {
      // #1572: Decorate's room-lights button names the pod you stand in.
      if (inBogApartment()) syncBogLightPodBar(engine);
      // CultManager: what you carry by walking rides at your feet.
      if (placing && carryBy === 'avatar') updateGhost(engine);
      syncFloating(engine);
    }
    // Ticket 52: the style column stays beside its piece while the camera eases.
    if (upgradePickerOpen()) placeUpgradePicker();
    // #687: the expand dialog follows the pack (HouseExpandDialog registerChangeSubscriber).
    if (expandOpen) drawHouseExpandDialog(engine);
  },

  onEvent(counter, amount, engine, detail) {
    wearFromEvent(engine, counter, detail);
    if (counter.startsWith('making_recipe:')) bonusFurnitureUpgrade(engine, counter.slice('making_recipe:'.length));
  },

  /**
   * G796: the house's Customize (furniture_chassis.js verbs.customize, sort_on 54, "Change it"):
   * on your own home street, on the house's door, the one target the house has.
   */
  decorateVerbs(target, verbs, engine) {
    if (target?.classId !== 'home_door' || target.state?.room !== 'street' || !onOwnHomeStreet() || !engine.homeContext?.().inHome) return null;
    const has = (id) => verbs.some((v) => v.id === id);
    // Ours (js/door-access.js): who may come in, from the door itself.
    const access = has(DOOR_ACCESS_VERB) ? null : doorAccessVerb(engine, 'house', target);
    const more = [
      ...(has(HOUSE_CUSTOMIZE_VERB) ? [] : [{ id: HOUSE_CUSTOMIZE_VERB, label: 'customize', sort: 54, tooltip: 'Change it', enabled: true, reason: '', energy: 0 }]),
      ...(access ? [access] : []),
    ];
    return more.length ? [...verbs, ...more] : null;
  },

  runVerbOverride(target, verbId, engine) {
    if (target?.classId !== 'home_door' || verbId !== HOUSE_CUSTOMIZE_VERB) return null;
    openHouseCustomize(engine);
    return true;
  },

  /** Protos on the home street (items/proto_*.js restore / remove verbs). */
  verbsFor(target, engine) {
    if (target?.classId === 'apartment_door') {
      return [{ id: 'apartment_leave', label: APARTMENT_ROOM_TEXT.leaveVerb, tooltip: target.subtitle || '', enabled: true, reason: '', primary: true, durationMs: 0 }];
    }
    if (target?.classId === 'apartment_switch') {
      if (!inBogApartment() && aptDecor?.bareBulbHidden === true) return [];
      if (inBogApartment() && bogAllLightsHidden(aptDecor, bogLayoutHere())) return [];
      const on = bulbLevel(aptDecor?.bulb) > 0;
      const bog = inBogApartment();
      return [{
        id: 'apartment_light_toggle',
        label: on ? APARTMENT_ROOM_TEXT.switchOffVerb : APARTMENT_ROOM_TEXT.switchOnVerb,
        tooltip: on
          ? (bog ? BOG_APARTMENT_TEXT.switchOffTip : APARTMENT_ROOM_TEXT.switchOffTip)
          : (bog ? BOG_APARTMENT_TEXT.switchOnTip : APARTMENT_ROOM_TEXT.switchOnTip),
        enabled: true,
        reason: '',
        primary: true,
        durationMs: 0,
        // #1896: a click still flips it (OWN_ONE_CLICK); its menu has a placed lamp's Brightness too.
      }, ...(mayDimBuiltIn(engine) ? [{ id: LIGHT_VERB, label: LIGHT_TEXT.verb, tooltip: LIGHT_TEXT.verbTip, enabled: true, reason: '', energy: 0, durationMs: 0 }] : [])];
    }
    if (target?.classId === 'home_light_switch') {
      // #1539: Flip (Turn on / Turn off what it works), owner only as every light.
      const sw = placedItem(decor, target?.state?.uid);
      if (!isLightSwitch(sw) || !mayTendLightsHere(engine)) return [];
      const builtIn = switchBuiltIn(sw, decor.placed);
      const n = switchWorks(sw, decor.placed, builtIn);
      return [{
        id: SWITCH_FLIP_VERB,
        label: n ? (switchIsOn(sw, decor.placed, builtIn) ? LIGHT_SWITCH_TEXT.turnOff : LIGHT_SWITCH_TEXT.turnOn) : LIGHT_SWITCH_TEXT.press,
        tooltip: n ? LIGHT_SWITCH_TEXT.pressTip(n) : LIGHT_SWITCH_TEXT.unwired,
        enabled: true,
        reason: '',
        primary: true,
        energy: 0,
        durationMs: 0,
      }];
    }
    if (target?.classId === 'home_lamp') {
      const uid = target?.state?.uid;
      const lightRows = homesFeature.pieceLightVerbs(uid, engine);
      const style = homesFeature.pieceStyleVerb(uid, engine);
      const out = lightRows.map((row, idx) => ({ ...row, primary: idx === 0 }));
      if (style) out.push(style);
      return out;
    }
    if (target?.classId === 'treehouse_back_door') {
      return [{ id: 'treehouse_back', label: TREEHOUSE_TEXT.backVerb, tooltip: target.subtitle || '', enabled: true, reason: '', primary: true, durationMs: 0 }];
    }
    if (target?.classId === 'treehouse_room_door' || target?.classId === TREEHOUSE_GATE_CLASS) {
      return [{ id: 'treehouse_leave', label: TREEHOUSE_TEXT.leaveVerb, tooltip: target.subtitle || '', enabled: true, reason: '', primary: true, durationMs: 0 }];
    }
    if (target?.classId === 'magic_rock') return magicRockVerbs(target, engine);
    if (target?.classId === DOOR_CLASS) return doorVerbs(target, engine);
    if (target?.classId === HOUSE_HATCH_CLASS) return [{ id: 'roof', label: ROOF_HATCH_TEXT.verb, tooltip: ROOF_HATCH_TEXT.house, enabled: true, reason: '', primary: true, durationMs: 0 }];
    const id = target?.state?.cultivationId;
    const item = id != null ? activeCult().items.find((row) => row.id === id) : null;
    if (!item?.depleted) return [];
    return protoVerbs(item, engine);
  },

  runVerb(target, verbId, engine) {
    if (target?.classId === 'treehouse_back_door' && verbId === 'treehouse_back') {
      // Out onto the back ledge, just past the round wall (a step off its end is the way down).
      const p = engine.player;
      // Lane treeq: a Ground treehouse's round door opens straight onto its yard, at floor level.
      if (p) Object.assign(p, { x: TREEHOUSE.back.stepX, y: (treehouseYard().floorLevel ? null : treehouseLedgeY(TREEHOUSE.back.stepX, GROUND_Y)) ?? GROUND_Y, vx: 0, vy: 0, onGround: true });
      engine.playSound?.('DOOR_OPEN', { volume: 0.5 });
      engine.setData?.('homeTreehouseBack', 'out');
      return true;
    }
    if ((target?.classId === 'treehouse_room_door' || target?.classId === TREEHOUSE_GATE_CLASS) && verbId === 'treehouse_leave') {
      // The home's way back is the street at your treehouse's door (teleportHome's source); #1060 the Back Gate's too.
      engine.playSound?.('DOOR_OPEN', { volume: 0.5 });
      engine.homeTravel?.('return');
      return true;
    }
    if (target?.classId === 'apartment_door' && verbId === 'apartment_leave') {
      // The home's way back is the hall at your door (teleportHome's source).
      engine.playSound?.('DOOR_OPEN', { volume: 0.5 });
      engine.homeTravel?.('return');
      return true;
    }
    if (target?.classId === 'apartment_switch' && verbId === 'apartment_light_toggle') {
      if (!inBogApartment() && apartmentDecor()?.bareBulbHidden === true) return false;
      if (inBogApartment() && bogAllLightsHidden(apartmentDecor(), bogLayoutHere())) return false;
      // #1315 (I484): flip the apartment's ceiling bulb / pod lanterns on/off and save (syncs live via #1314).
      setBulb(bulbLevel(apartmentDecor().bulb) > 0 ? 0 : 1);
      engine.playSound?.('CLICK_SUCCESS', { volume: 0.45 });
      // #1572: a placed Light Switch that works the lanterns shows its lever as they are.
      if (inBogApartment()) renderFurniture(engine);
      engine.save?.();
      return true;
    }
    if (target?.classId === 'apartment_switch' && verbId === LIGHT_VERB) return openBuiltInLightPicker(engine, target);
    if (target?.classId === 'home_light_switch' && verbId === SWITCH_FLIP_VERB) {
      return Boolean(flipSwitchFor(engine, target?.state?.uid)?.ok);
    }
    if (target?.classId === 'home_lamp') {
      const uid = target?.state?.uid;
      if (homesFeature.runPieceLightVerb(uid, verbId, engine)) return true;
      const style = homesFeature.pieceStyleVerb(uid, engine);
      if (style && style.id === verbId) return Boolean(homesFeature.openPieceStyle(uid, engine));
      return false;
    }
    if (target?.classId === DOOR_CLASS) return runDoorVerb(target, verbId, engine);
    if (target?.classId === HOUSE_HATCH_CLASS && verbId === 'roof') {
      // #1081, I745: the house's own roof; a flat lot house's hatch keeps its street roof (as on live).
      const inside = houseHatchLeadsInside(shownOwnHouse(engine));
      if (!(inside && climbOntoHouseRoof(engine, Number(target.sprite?.x)))) climbOutOfHouse(engine);
      return true;
    }
    if (target?.classId === 'magic_rock' && (ROCK_VERB_IDS.includes(verbId) || verbId === 'talk_to')) {
      return runRockVerb(target, verbId, engine);
    }
    const id = target?.state?.cultivationId;
    const item = id != null ? activeCult().items.find((row) => row.id === id) : null;
    if (!item?.depleted) return false;
    if (verbId === 'remove') {
      if (!confirmRemove(engine, item.id)) engine.toast('Nothing to remove.');
      return true;
    }
    if (verbId === 'restore') return projectApi.open(engine, restoreJobId(item, activeCult())) || true;
    if (verbId === 'pour_wotd') {
      if (!pourWine(engine, item.id)) engine.toast('Nothing to cancel.');
      return true;
    }
    return false;
  },

  /**
   * G335 (multiplayer): what a ledger correction could not take from the pack comes out of the
   * house, as the site took it out of the stored save (js/ledger-house.js); answers what it took.
   */
  /**
   * Trophies standing in the house, on every floor, for the Humble Bragger (locations/home.js 46-50
   * and trophy_base verbs.drop 94-98 count the home's interior and exterior, not the Tower).
   */
  homeTrophiesPlaced() {
    return placedTrophies([houseDecor, ...(floors.upper || [])]);
  },

  /**
   * #1094: the stacks the home keeps that are of `classTsid` or hold something, in every room (the
   * house's floors, the Tower's, the apartment, the treehouse): each cabinet slot (a bag in one with what
   * it holds) and each display box's stack. The rows themselves, to read (features/gifts-feature.js finds
   * the wrapped Gift Boxes kept here by their ids).
   */
  storedStacksOf(classTsid) {
    const cls = String(classTsid || '');
    const out = [];
    for (const room of homeRooms()) {
      for (const row of Array.isArray(room?.placed) ? room.placed : []) {
        for (const slot of Array.isArray(row?.contents) ? row.contents : []) {
          if (slot && (slot.classTsid === cls || Array.isArray(slot.contents))) out.push(slot);
        }
        if (row?.display?.classTsid === cls) out.push(row.display);
      }
    }
    return out;
  },

  /**
   * How many of a class the home holds, in furniture storage and standing anywhere in it; a trophy
   * on show in a trophy case too (#876: the guards missed those, js/home-trophies.js trophyHoldings).
   */
  homeFurnitureHeld(classTsid) {
    const cls = String(classTsid || '');
    const rooms = homeRooms();
    if (isTrophyDecor(cls)) {
      const h = trophyHoldings({ storage: houseDecor.storage, rooms })[cls];
      return h ? h.stored + h.standing + h.onCase : 0;
    }
    let n = Math.max(0, Math.floor(Number(houseDecor.storage?.[cls]) || 0));
    for (const room of rooms) {
      for (const row of Array.isArray(room?.placed) ? room.placed : []) if (row?.classTsid === cls) n += 1;
    }
    return n;
  },

  /**
   * #1092: class -> count of everything the home keeps (furniture storage, every cabinet's slots and
   * the bags in them, display boxes), on every floor, the Tower, the apartment and the treehouse.
   */
  homeItemsHeld() {
    return homeHeldCounts(homeRooms());
  },

  /**
   * I345 (the Finder, js/item-finder.js): every room you keep things in, to read: { rooms: [{ zone, floor, label,
   * decor, here }], storage } with `here` the one you stand in, or null before you have a home.
   */
  homeFinderRooms(engine) {
    const home = engine?.homeContext?.() || {};
    if (home.owned !== true) return null;
    const standing = home.inHome && scene?.room === 'interior' && !scene.construction ? decor : null;
    const rooms = [];
    const add = (zone, floor, label, room) => { if (room) rooms.push({ zone, floor, label, decor: room, here: room === standing }); };
    for (let i = 0; i <= (floors.upper || []).length; i += 1) add('house', i, floorName(i), houseFloorDecor(i));
    const tower = towerApi.state();
    if (tower?.built) for (let i = 0; i < tower.floors; i += 1) add('tower', i, towerApi.floorTitle(i), towerDecor[i]);
    // R99: each apartment and treehouse, `floor` its room number, by its address when you hold more than one.
    for (const [kind, shown] of [['apartment', aptDecor], ['treehouse', treeDecor]]) {
      const all = [[homeRoomNo(kind), shown], ...[...otherRooms[kind]].map(([n, r]) => [n, r.decor])].filter(([, d]) => d).sort((a, b) => a[0] - b[0]);
      for (const [n, d] of all) add(kind, n, engine.query?.('abodeRoomName', kind, n, engine) || '', d);
    }
    return { rooms, storage: houseDecor.storage, styles: houseDecor.styles };
  },

  /**
   * I345: the trip to a room the Finder named, by the ways there already are: /house and /tower
   * (slash-commands-feature homeTripRun), the Door between the house's floors, the Tower's elevator, the
   * Home window's apartment and treehouse. `x`: where in a house floor to stand. Resolves true once there
   * (the apartment and treehouse: once under way, to their door).
   */
  async homeFinderGo({ zone, floor = 0, x = 0 } = {}, engine) {
    if (zone === 'apartment' || zone === 'treehouse') {
      const went = await engine.query?.('abodeRoomGo', zone, floor, engine);
      if (went != null) return went === true;
      return engine.query?.(zone === 'apartment' ? 'apartmentShortcutGo' : 'treehouseShortcutGo', engine) === true;
    }
    const inHome = engine.homeContext?.()?.inHome === true;
    if (zone === 'tower') {
      if (inHome && inTower()) return towerApi.goToFloor(engine, floor, 'elevator');
      return (await engine.query?.('homeTripRun', '/tower', { towerFloor: floor }, engine)) === true;
    }
    if (zone !== 'house') return false;
    if (!(inHome && houseFloorHere() != null) && (await engine.query?.('homeTripRun', '/house', {}, engine)) !== true) return false;
    if (houseFloorHere() === floor) return true;
    return goToHouseFloor(engine, floor, x);
  },

  /**
   * js/home-trophies.js giveTrophy (#876): a trophy given goes into furniture storage (the Private
   * Trophy Storage the case opens, the Furniture tab), never the pack, as in Glitch (bag.js 98-104).
   */
  homeStoreTrophy(classTsid, n = 1) {
    const cls = String(classTsid || '');
    const count = Math.floor(Number(n));
    if (!isTrophyDecor(cls) || !(count > 0)) return null;
    houseDecor.storage ||= {};
    houseDecor.storage[cls] = Math.max(0, Math.floor(Number(houseDecor.storage[cls]) || 0)) + count;
    return true;
  },

  ledgerTakeBack(want, engine) {
    // Ticket 51: a cabinet taken away leaves what was in it in the pack, as the site's remove does.
    const spill = {};
    const taken = takeFromHouse(homeRooms(), want, spill);
    for (const [c, n] of Object.entries(spill)) engine.inv[c] = (Number(engine.inv[c]) || 0) + n;
    if (Object.keys(spill).length) engine.refreshPack?.();
    if (Object.keys(taken).length && engine?.homeContext?.()?.inHome) engine.refreshHomeScene?.();
    return taken;
  },

  /**
   * Where the Mail Dispatcher stands on your home street (world x), clear of the gate, the
   * signpost, the Mailbox, the door and the cultivations (home-street-fixtures); null elsewhere.
   */
  homeDispatcherX() {
    return dispatcherWorldX();
  },

  /** Report 153: true while the owner has put the Mail Dispatcher away (on their own home street); else null. */
  homeDispatcherAway() {
    return onOwnHomeStreet() && dispatcherAway(cult) ? true : null;
  },

  /** Report 153: the Mail Dispatcher's Put away verb (mail-courier-feature) and QA: { ok, reason? }. */
  homeDispatcherPutAway(engine) {
    return putAwayHomeDispatcher(engine);
  },

  /** Report 153: Put out Mail Dispatcher (the Cultivate banner) and QA: { ok, kept?, rx? }. */
  homeDispatcherPutOut(engine) {
    return putOutHomeDispatcher(engine);
  },

  /**
   * G1245: the Vine Radio on your own home street: { x, y } where it stands (its spot, the Mailbox's
   * ground) and its music (cult.radio), or null while it is put away, in the house or elsewhere.
   */
  homeRadio(engine) {
    const x = fixtureWorldX('radio');
    if (x == null) return null;
    const mailbox = (engine?.interactables || []).find((t) => t.classId === 'npc_mailbox' && t.sprite && !t.sprite.destroyed);
    return { x: Math.round(x), y: mailbox ? mailbox.sprite.y : null, state: radioState(cult) };
  },

  /**
   * #782: the Vine Radio's music as the home street keeps it ({ out, state }), read without the scene
   * drawn last: game.js sets a room's music before it draws the room, so the way out of the house
   * finds the street's radio playing and carries the same music on (#474).
   */
  /** The Vine Radio nudge: Cultivate is open (vine-radio-feature clears its note). */
  homeCultivating() {
    return mode === 'cultivate';
  },

  /** The Vine Radio nudge: show `text` by the Cultivate button with one pulse, or '' to clear it. */
  homeCultivateNudge(text, engine) {
    const next = String(text || '');
    if (next === cultivateNudge.text) return true;
    cultivateNudge = { text: next, pulsed: false };
    renderModes(engine);
    return true;
  },

  homeRadioStreetState() {
    return { out: radioOut(cult), state: radioState(cult) };
  },

  /** G1245: the radio's music choice on your home street (cult.radio, saved with it), or null elsewhere. */
  homeRadioState() {
    return radioState(cult);
  },

  /** G1245: keep a new music choice with your home street (the Choose music sheet, Stop, Play). */
  homeRadioSet(next, engine) {
    const out = setRadioState(cult, next);
    if (!out) return null;
    engine?.save?.();
    publish(engine);
    return out;
  },

  /** G1245: Put out / Put away (the Cultivate banner and actions) and QA: { ok, reason?, kept?, rx? }. */
  homeRadioPutOut(engine) {
    return putOutHomeRadio(engine);
  },
  homeRadioPutAway(engine) {
    return putAwayHomeRadio(engine);
  },

  /**
   * #782: the House Radio in your own house: { state, owned, placed, here, piece }, where `here` is
   * true on a house floor or in the back yard (not the Tower, not the street), or (#995) in your
   * apartment, `placed` whether it stands in that place (the house, or the apartment), and `piece` is
   * the one standing in this room ({ item, view, x, y }, or null). Null when you own no home or are away.
   */
  homeHouseRadio(engine) {
    const home = engine?.homeContext?.();
    if (!home?.inHome || !home.owned) return null;
    // Asked while game.js sets the music for a scene it is still building (renderHomeScene), so
    // where you are is read from the room being entered, not the scene drawn last.
    const tower = towerApi.currentFloor() != null;
    const apartment = engine.streetTsid === APARTMENT_TSID;
    const treehouse = engine.streetTsid === TREEHOUSE_TSID;
    const here = (engine.streetTsid === HOME_INTERIOR_TSID && !tower) || apartment || treehouse;
    const placed = apartment ? houseRadioInApartment() : treehouse ? houseRadioInTreehouse() : houseRadioInHouse();
    // #995: each place's own choice (the apartment's kept with the apartment, the treehouse's with the treehouse).
    const state = apartment ? aptRadioState() : treehouse ? treeRadioState() : houseRadioState();
    return { state, owned: state.owned, placed, here, tower, apartment, treehouse, street: radioState(cult), streetOut: radioOut(cult), piece: here ? houseRadioPieceHere() : null };
  },

  /**
   * I375 (Play where I am, js/play-where.js): true while any radio of yours that visitors can hear is
   * on it (the Vine Radio out on your street, a House Radio standing in the house or the apartment,
   * itself on it or on Same as my street radio while the Vine Radio is); null otherwise.
   */
  homeRadioWhereOn() {
    const street = radioState(cult);
    const vine = radioOut(cult) && street.on && street.pick === WHERE_PICK;
    const follows = (st) => st.owned && st.on && (st.pick === WHERE_PICK || (st.pick === HOUSE_RADIO_SAME && vine));
    const house = houseRadioInHouse() && follows(houseRadioState());
    const apartment = houseRadioInApartment() && follows(aptRadioState());
    const treehouse = houseRadioInTreehouse() && follows(treeRadioState());
    return vine || house || apartment || treehouse ? true : null;
  },

  /** #782: the House Radio's state anywhere (the Vine Radio's sheet asks while you are on the street); #995 `where` it stands. */
  homeHouseRadioState() {
    return { state: houseRadioState(), placed: houseRadioStands(), where: houseRadioInHouse() ? 'house' : houseRadioInApartment() ? 'apartment' : houseRadioInTreehouse() ? 'treehouse' : '', ...houseRadioCounts() };
  },

  /**
   * #782: keep a new House Radio choice ({ on, pick, blocks }) with the house; the new state, or null.
   * #995: in your apartment, with the apartment (each place its own choice).
   */
  homeHouseRadioSet(next, engine) {
    const st = houseRadioState();
    if (!st.owned) return null;
    if (engine?.streetTsid === APARTMENT_TSID) {
      const apt = apartmentDecor();
      const { count, ...own } = normalizeHouseRadio({ ...aptRadioState(), ...next, owned: true });
      apt.houseRadio = own;
      engine?.save?.();
      publish(engine);
      return aptRadioState();
    }
    if (engine?.streetTsid === TREEHOUSE_TSID) {
      const tree = treehouseDecor();
      const { count, ...own } = normalizeHouseRadio({ ...treeRadioState(), ...next, owned: true });
      tree.houseRadio = own;
      engine?.save?.();
      publish(engine);
      return treeRadioState();
    }
    houseDecor.houseRadio = normalizeHouseRadio({ ...st, ...next, owned: true });
    engine?.save?.();
    publish(engine);
    return houseRadioState();
  },

  /** #782: buy it (the Vine Radio's Choose music row): { ok, reason? }. */
  homeHouseRadioBuy(engine) {
    return buyHouseRadio(engine);
  },

  /** #782: "Go home and decorate" (resolves true once Decoration Mode is open on the radios). */
  homeHouseRadioDecorate(engine) {
    return decorateHouseRadio(engine);
  },

  /** Ticket 51: redraws the room's furniture (a box's count or a cabinet changed under it). */
  /**
   * G683: what a first claimed Quarter lot or apartment came with (js/old-house-storage.js
   * HOUSE_FURNISHINGS), into the house's furniture storage. Returns the classes given.
   */
  /** Furniture storage as a trade or a shrine may ask for it: { class: { plain, styled } }, or null with no home (js/home-decor.js storedGoods). */
  homeStoredFurniture(engine) {
    return engine?.homeOwned?.() ? storedGoods(houseDecor) : null;
  },

  /** `n` plain pieces of a class leave furniture storage (into a trade's hold, or given to a shrine): true, or false and nothing moved. */
  homeTakeFurniture(classTsid, n, engine) {
    if (!engine?.homeOwned?.() || !takeStored(houseDecor, String(classTsid || ''), n)) return false;
    if (scene && mode === 'decorate') renderBar(engine);
    publish(engine);
    return true;
  },

  /** G683 (the Moving Box): furniture back into the house's furniture storage ({ class: n }). */
  homeStoreFurniture(counts, engine) {
    if (!engine?.homeOwned?.()) return 0;
    let n = 0;
    for (const [cls, k] of Object.entries(counts || {})) {
      const c = Math.floor(Number(k) || 0);
      if (!furnitureDef(cls) || c <= 0) continue;
      houseDecor.storage[cls] = (houseDecor.storage[cls] || 0) + c;
      n += c;
    }
    if (n) {
      if (scene && mode === 'decorate') renderBar(engine);
      publish(engine);
    }
    return n;
  },

  /** G683: the ground floor room's walls in world x ({ l, r }), inside its end caps. */
  homeRoomSpan(engine) {
    const x0 = savedHouseX ?? houseX0();
    return { l: x0 + INTERIOR.endCapW, r: x0 + interiorWidth(houseDecor) - INTERIOR.endCapW };
  },

  /**
   * #873: the world x spans of the house room's floor pieces drawn in front of you (FG_FURN,
   * furnitureDrawsInFront), where a stack set down on the floor would be hidden behind them (the
   * Moving Box's unpack keeps clear of them, js/old-house-storage.js unpackSpots).
   */
  homeFrontSpans(engine) {
    const x0 = savedHouseX ?? houseX0();
    return (houseDecor?.placed || [])
      .filter((item) => item?.slot === 'floor' && furnitureDrawsInFront(item) && Number.isFinite(item.x))
      .map((item) => {
        const { w } = furnitureSize(item.classTsid, item.upgradeId);
        return { l: x0 + item.x - w / 2, r: x0 + item.x + w / 2 };
      })
      .filter((s) => s.r > s.l);
  },

  homeFurnish(quarterId, engine) {
    if (!engine?.homeOwned?.()) return [];
    const given = grantFurnishings(houseDecor, quarterId);
    if (given.length) {
      if (scene && mode === 'decorate') renderBar(engine);
      publish(engine);
      engine.save?.();
    }
    return given;
  },

  /** #897 (snap-frame-feature's re-check): a frame's picture holder drawn again for a new site answer. */
  paintFramedSnap(engine, holder, pic) {
    if (engine?.PIXI) paintFramedSnap(engine.PIXI, holder, pic);
  },

  refreshFurniture(engine) {
    if (scene?.furnitureLayer) renderFurniture(engine);
  },

  /**
   * QA and tests (ARRANGE): 'undo', 'redo', 'nudge' (args [dx, dy], fast), 'grid' (toggle), 'size',
   * 'guides', 'select' (kind, id), 'state'. Each acts as its key or button does.
   */
  homeArrange(action, ...args) {
    const engine = args.at(-1)?.setData ? args.pop() : null;
    if (!engine) return null;
    if (action === 'undo') return undoArrange(engine);
    if (action === 'redo') return undoArrange(engine, true);
    if (action === 'nudge') return nudgeSelected(engine, args[0], Boolean(args[1]));
    if (action === 'swap') return swapForQa(engine, args[0], Number(args[1]), Number(args[2]));
    // QA only, never off a developer's machine online: learn Nudgery I and II as &nudgery=2 does ('learn', 3: and III).
    if (action === 'learn' && qaHandlesAllowed() && engine.grantSkill) {
      for (const id of ['nudgery_1', 'nudgery_2', 'nudgery_3'].slice(0, Number(args[0]) === 3 ? 3 : 2)) if (!engine.learnedSkills.includes(id)) engine.grantSkill(id);
      renderBar(engine);
      return engine.learnedSkills.filter((id) => id.startsWith('nudgery'));
    }
    // Nudgery III: 'pick' (ids, the first is the anchor), 'line', 'space', 'tilt' (dir), as the clicks and buttons do.
    if (action === 'pick') {
      const ids = (Array.isArray(args[0]) ? args[0] : []).map(Number);
      if (!steward(engine) || mode !== 'decorate') return [];
      setPicked(engine, ids, ids[0]);
      return pickedNow();
    }
    // #1538: 'pickthings' (thing keys, featureId:id, the first is the anchor); 'selectthing' (one key).
    if (action === 'pickthings') {
      const keys = (Array.isArray(args[0]) ? args[0] : []).map(String);
      if (!steward(engine) || mode !== 'decorate') return [];
      setPickedThings(engine, keys, keys[0]);
      return pickedThingsNow(engine);
    }
    if (action === 'selectthing') {
      clearPicked();
      selected = args[0] && findThing(engine, String(args[0])) ? { kind: 'thing', id: String(args[0]) } : null;
      drawStackSelection(engine);
      renderBar(engine);
      syncFloating(engine, true);
      publish(engine);
      return selected;
    }
    if (action === 'roomx') return roomX0();
    if (action === 'selectstack') {
      selectStack(engine, args[0]);
      return selected;
    }
    // QA only (a developer's machine): drop one of a pack item `cls` at room (x, y), from nowhere (#1777).
    if (action === 'drop' && qaHandlesAllowed() && mode === 'decorate') {
      engine.inv[args[0]] = (Number(engine.inv[args[0]]) || 0) + 1;
      const at = stackSpotAt({ x: Number(args[1]), y: Number(args[2]) });
      const res = engine.dropPackStackAt?.(args[0], 1, at.x + roomX0(), at.y, { pointer: true });
      settleRoomStacks(engine);
      return res;
    }
    // QA only (a developer's machine): set a piece of `cls` down at room (x, y) in Decorate, from nowhere.
    if (action === 'place' && qaHandlesAllowed() && mode === 'decorate' && decor && furnitureDef(args[0])) {
      decor.storage[args[0]] = (decor.storage[args[0]] || 0) + 1;
      const at = { x: Number(args[1]) || 400, ...(args[2] != null ? { y: Number(args[2]) } : {}) };
      const res = placeFurniture(decor, engine.inv, args[0], at, { from: 'storage' });
      // I450: in style `args[3]`.
      if (res.ok && args[3] != null && upgradeRow(args[0], args[3])) {
        res.item.upgradeId = String(args[3]);
        moveFurniture(decor, res.item.id, at);
      }
      renderFurniture(engine);
      engine.save();
      publish(engine);
      return res.ok ? { id: res.item.id, x: res.item.x, y: res.item.y } : null;
    }
    if (action === 'layouts') return toggleLayouts(engine);
    if (action === 'layout') return runLayout(engine, args[0] === 'save' ? 'save' : 'use', Number(args[1]) || 0);
    if (action === 'line') return arrangeGroup(engine, 'line');
    if (action === 'space') return arrangeGroup(engine, 'space');
    if (action === 'line-column' || action === 'space-column') return arrangeGroup(engine, action);
    if (action === 'tilt') return tiltSelected(engine, Number(args[0]) || 0);
    if (action === 'grid') return toggleArrangeGrid(engine);
    if (action === 'size') return setArrangePrefs(engine, nextGridSize(arrangePrefs));
    if (action === 'guides') return setArrangePrefs(engine, { ...arrangePrefs, guides: !arrangePrefs.guides });
    if (action === 'select') {
      selected = args[0] ? { kind: args[0], id: Number(args[1]) } : null;
      if (mode === 'decorate') renderFurniture(engine);
      else drawCultivationMarkers(engine);
      renderBar(engine);
      syncFloating(engine, true);
      publish(engine);
      return selected;
    }
    return { prefs: { ...arrangePrefs }, undo: arrangeHistory.size, redo: arrangeHistory.redoSize, readout: readoutText(), last: arrangeLast, live: arrangeLive, pieces: (decor?.placed || []).map((r) => ({ id: r.id, classTsid: r.classTsid, x: r.x, y: r.y, plat: r.plat || '', facingRight: Boolean(r.facingRight), tilt: Number(r.tilt) || 0, on: r.on ?? null, page: piecePage(engine, r) })), picked: pickedNow(), selected: selected ? { kind: selected.kind, id: selected.id } : null, stacks: roomStacks(engine).map((r) => ({ id: r.id, classTsid: r.classTsid, x: r.x, y: r.y, on: r.on ?? null, flip: r.flip === true })), things: placedThings(engine).map((t) => ({ key: thingKey(t), classTsid: t.classTsid, x: t.row.x, y: t.row.y, on: t.row.on ?? null, flip: t.row.flip === true, facing: Math.sign(t.target?.sprite?.scale?.x ?? 1) })), pickedThings: pickedThingsNow(engine), cultivations: (activeCult()?.items || []).map((r) => ({ id: r.id, protoClass: r.protoClass, rx: r.rx })) };
  },

  /** QA / tests. */
  _state() {
    return { rooms: homeRooms(), roomParts: homeRoomParts, buyback, decor, houseDecor, towerDecor, aptDecor, aptAt, aptCult, bogCult, treeDecor, treeCult, treeAt, floors, cult, backCult, yardStyle, savedHouseX, savedStreetHouseX, rockFlags, rockTarget, mode, placing, selected, scene, houseVisits };
  },
  _runFurnitureAction(engine, action, arg) {
    return runFurnitureAction(engine, action, arg);
  },
  _setMode(engine, next) {
    setMode(engine, next);
  },

  /**
   * G226: the world x of the house's left end that the stacks dropped indoors
   * (and a Craftybot set down there) are kept against; room x + this = world x.
   */
  roomWorldX() {
    return savedHouseX ?? houseX0();
  },

  /**
   * #1074: where a thing let down at world (x, y) in the room on show rests, as a stack would (a
   * table top or shelf under it, else the floor): { x, y, on } in world px, or null outside a room.
   * Giant Icons' and the Garden Gnome's Place ask it.
   */
  /** #1588: hang a placed Icon's or Garden Gnome's sprite on piece `on` (null: take it down). True when hung now. */
  homeHangOnPiece(sprite, on, at, engine) {
    return hangOnPiece(engine, sprite, on, at);
  },

  homeRestSpot(x, y) {
    return restSpotAt(x, y);
  },

  /**
   * #1881 (giant-icons-feature): the Giants' Wall Crests in the room on show, yours or on a visit, each { id, giant,
   * label, imbued, x, y (its foot, world px), w, h, art() (its drawn picture) }; null with no room drawn.
   */
  homeCrests() {
    if (scene?.room !== 'interior' || scene.construction || !scene.furnitureViews) return null;
    return (decor?.placed || []).filter((row) => crestGiant(row) && scene.furnitureViews.has(row.id)).map((row) => ({
      id: row.id,
      giant: crestGiant(row),
      label: pieceLabel(row, furnitureDef(row.classTsid).label),
      imbued: row.imbued === true,
      x: row.x + roomX0(),
      y: row.y + roomY0(),
      ...furnitureSize(row.classTsid, row.upgradeId, row),
      art: () => scene?.furnitureViews?.get(row.id)?.art || null,
    }));
  },

  /** #1881: marks a crest in your own room as holding its Icon, or not, and draws it so. */
  homeCrestImbued(id, on, engine) {
    const row = placedItem(decor, id);
    if (!row || !crestGiant(row) || (row.imbued === true) === Boolean(on)) return false;
    if (on) row.imbued = true;
    else delete row.imbued;
    renderFurniture(engine);
    return true;
  },

  /**
   * Lane roofkeep (game.js spawnDroppedItemStack): during a Customize try, where a stack lying on the
   * house shows on the house tried ({ x, y }), or null. Nothing is kept until the window keeps a house.
   */
  stackShownAt(stack, engine) {
    return triedStackSpot(engine, stack);
  },

  /** Lane roofkeep (drops-mp-feature): the shared stacks at your own home came; those on a house since changed go onto it. */
  homeSharedStacksHere(engine) {
    carrySharedHere(engine);
    return null;
  },

  /**
   * R50 (drops-mp-feature): a stack claimed in Decoration Mode is down in the save as `id` (null: the
   * claim was refused); still decorating, it is the one selected, to move on or pick up.
   */
  homeStackClaimed(id, engine) {
    if (!engine || mode !== 'decorate') return null;
    settleRoomStacks(engine);
    if (id && stackRow(engine, id)) {
      selected = { kind: 'stack', id };
      engine.setData('homeStackLast', `claimed:${id}`);
    }
    drawStackSelection(engine);
    renderBar(engine);
    publish(engine);
    return null;
  },

  /**
   * G1225 (#647) / #1321: the world x of the wall between an outdoor yard/balcony and the indoor room
   * (solid to animals coming from the yard side), or null where there is none (a Tower floor, an upper
   * floor, no back yard, a public street):
   * - House ground floor (`RH_HOME_INT` / `MPH_<owner>_IN`): house left end + YARD_WALL_DX (inc_homes.js 1424-1431).
   * - Treehouse (`RH_HOME_TREE` / `MPH_<owner>_TREE`): yard right edge (`treehouseYard().right`: 390 at trunk
   *   under a hanging deck, 0 at the doorway ramp of a Ground treehouse).
   * - Apartment (`RH_HOME_APT` / `MPH_<owner>_APT`): doorway wall (`APARTMENT.x0 + YARD_WALL_DX`).
   */
  homeAnimalWall(engine) {
    return homeAnimalBoundsFrom(engine)?.wall ?? null;
  },

  /**
   * #1321: full walkable bounds for animals in a split home scene ({ left, wall, yardFloorY, roomLeft? }),
   * or null outside one (House ground floor, Treehouse, Apartment — own or visited).
   */
  homeAnimalBounds(engine) {
    return homeAnimalBoundsFrom(engine);
  },

  /**
   * snaprims (Austin 2026-12-12: no highlight lines in a Snap): Decorate's and Cultivate's marks
   * a picture leaves out (game.js withoutHighlights): the selection and hover outlines, the drop
   * rings, the stamp glow and the cultivation pads.
   */
  snapHighlights() {
    if (!scene) return null;
    return [scene.furnSel, ...(scene.furnPicked || []), scene.pickBoxView, scene.stackSel, ...(scene.thingSel || []), scene.hoverGlow, scene.sdbMarker, scene.caseMarker, scene.markers, scene.background?.marks]
      .filter((node) => node && !node.destroyed);
  },

  /** G1284 (js/home-shot-render.js): the home location a whole-home picture shows, or null. */
  homeShotSource(engine, kind = null) {
    return homeShotSource(engine, kind);
  },

  /**
   * G1283 (features/profiles-feature.js, the Tower's public page): the player's own Tower as its
   * picture's key needs it ({ built, style, floors, expanding, name }), or null without a built one.
   */
  homeTowerInfo() {
    const t = towerApi.state?.();
    if (!t?.built) return null;
    return { built: true, style: t.style || 'base', floors: t.floors, expanding: Boolean(t.expanding), name: t.name || '' };
  },

  /** G226: game.js dropped-stack key; each Tower floor has its own. */
  /** #1161: game.js packDropPoint, your own room: a piece's top under the Drop key's point (home-decor.js dropSurfaceAt), world x and y. */
  homeDropSurface(x, y, lineY, engine) {
    return decor ? dropSurfaceAt(decor, Number(x) - roomX0(), y, lineY) : null;
  },
  /** #1305: whether Decoration Mode is currently active in the home. */
  homeDecorating() {
    return mode === 'decorate';
  },
  dropTsid(tsid) {
    // R99: what lies in each of your apartments and treehouses is its own.
    if (tsid === APARTMENT_TSID || tsid === TREEHOUSE_TSID) return placeKey(tsid) === tsid ? null : placeKey(tsid);
    if (tsid !== HOME_INTERIOR_TSID) return null;
    const floor = towerApi.currentFloor();
    if (floor != null) return towerDropTsid(floor);
    // G153: each upper house floor keeps its own stacks.
    return floors.at > 0 ? `${HOUSE_FLOOR_DROP_PREFIX}${floors.at}` : null;
  },

  /**
   * G226: shift+C (game.js keydown asks before C opens Making). G231: handled
   * everywhere, as the client's SHIFT_PLUS_C was: away from home it only clicks.
   */
  cultivateKey(engine) {
    const out = toggleCultivateKey(engine);
    engine.setData?.('homeCultivateKey', out);
    return true;
  },

  /**
   * QA and tests: cultivate `protoClass` at world x in the yard you stand in (the home street, the
   * back yard, your apartment's balcony), with your own level and iMG, as carrying it there and
   * pressing Place does. Returns cultivate's answer ({ ok, item, cost } or { ok: false, msg }).
   */
  /** QA / tests: the Remove button on cultivation `id` (its Please Confirm! prompt, as the pop's Remove). */
  confirmRemoveCultivation(id, engine) {
    if (!activeCult().items.some((row) => row.id === Number(id))) return false;
    selected = { kind: 'cultivation', id: Number(id) };
    return confirmRemove(engine);
  },

  cultivateAt(protoClass, x, engine) {
    if (!scene || !inYard() || !cultivationDef(protoClass)) return { ok: false, reason: 'here' };
    beginCultivate(engine, protoClass, { confirmed: true });
    const res = placeAtPointer(engine, { x: Math.round(Number(x) || 0), y: yardGroundY() }) || { ok: false };
    if (!res.ok) {
      placing = null;
      destroyGhost();
    }
    return res;
  },

  /**
   * G231: the house edit mode open now ('cultivate' | 'decorate'), or null.
   * Camera Mode's plain C does nothing while one is (TSMainView.as cKeyHandler
   * 790-800: decorator_mode, chassis_mode, cult_mode).
   */
  homeEditMode() {
    return scene && mode ? mode : null;
  },

  /** Decoration Mode hides the avatar (HandOfDecorator start(): hidePCs): no Enter hint over what is near it. */
  quietEnterHint() {
    return scene && mode === 'decorate' ? true : null;
  },

  /** #1448: "Quiet finished decor" silences cyan reach-glow & hover rims on placed home decor outside Decorate mode. */
  glowHeld(target) {
    return isQuietedDecorTarget(target);
  },

  /** #1448: "Quiet finished decor" silences walk-past & hover tooltips on quieted decor targets while keeping doors, exits, machines & storage boxes normal. */
  quietTargetHint(target) {
    return isQuietedDecorTarget(target);
  },

  /** butler_hints.js:383: how many times you have gone into your house. */
  houseVisits() {
    return houseVisits;
  },

  /** Housing Style Showroom (#1536) sandbox helpers (practice copy only). */
  showroomSeed(opts = {}, engine = null) {
    showroomActive = true;
    ensureThreeHouseFloors();
    const classes = Array.isArray(opts?.classes) ? opts.classes : [];
    const count = Number(opts?.count) || 20;
    stockShowroomStorage(classes, count);
    houseDecor.houseRadio = normalizeHouseRadio({ ...(houseDecor.houseRadio || {}), owned: true });
    if (scene && mode === 'decorate') renderBar(engine);
    publish(engine);
    return { ok: true, floors: floorCount(floors), stocked: Object.keys(houseDecor.storage || {}).length };
  },
  /** Look inside (I733): every home as it is sold, not as the visiting character left theirs. Practice copy only. */
  showroomFresh(engine) {
    if (engine?.mode === 'multiplayer') return null;
    showroomActive = true;
    houseDecor = createHomeDecorState({ yardDoor: true });
    floors = createFloorsState();
    aptDecor = null;
    treeDecor = null;
    for (const kind of ['apartment', 'treehouse']) {
      otherRooms[kind].clear();
      setHomeRoomNo(kind, 0);
    }
    publish(engine);
    return { ok: true, floors: floorCount(floors) };
  },
  showroomEnterPlace(spec, engine) {
    return showroomEnterPlace(spec, engine);
  },
  showroomResetRoom(opts, engine) {
    return showroomResetRoom(engine, opts?.classes || [], opts?.count || 20);
  },
  showroomSetFrame(style, engine) {
    if (!inHouse() || !decor) return false;
    const res = setHomeFrameStyle(decor, style, { labTier: 5 });
    if (!res.ok) return false;
    engine?.playSound?.('UI_TOGGLE', { volume: 0.45 });
    scene?.background?.redraw?.(null, { drawn: () => resnapMiniMap(engine, 'frame') });
    renderBar(engine);
    publish(engine);
    engine?.save?.();
    return true;
  },
  showroomSetBogStyle(style, engine) {
    if (!BOG_APARTMENT_STYLES.includes(style)) return false;
    if (!inBogApartment()) return showroomEnterPlace({ place: 'bog', bogStyle: style }, engine);
    const res = setBogApartmentLayout(decor, style);
    if (!res.ok) return false;
    engine?.playSound?.('UI_TOGGLE', { volume: 0.45 });
    engine?.save?.();
    engine?.refreshHomeScene?.();
    renderBar(engine);
    publish(engine);
    return true;
  },
  async showroomToggleDecorate(engine) {
    if (!engine) return false;
    if (scene?.room === 'street') {
      const ok = await showroomEnterPlace({ place: 'house', floor: 0 }, engine);
      if (ok && scene?.room === 'interior') setMode(engine, 'decorate');
      return mode === 'decorate';
    }
    if (scene?.room === 'interior') {
      setMode(engine, mode === 'decorate' ? null : 'decorate');
      return mode === 'decorate';
    }
    return false;
  },
  showroomOpenCustomize(engine) {
    return openHouseCustomize(engine);
  },
  showroomOpenStyle(engine) {
    return openStyleDialog(engine);
  },
  showroomRoomInfo() {
    return {
      room: scene?.room || '',
      inHouse: inHouse(),
      inApartment: inApartment(),
      inBog: inBogApartment(),
      inTreehouse: inTreehouse(),
      floor: floors.at,
      floorCount: floorCount(floors),
      frameStyle: decor?.frameStyle || 'groddle',
      bogStyle: inBogApartment() ? resolveBogStyle(decor, aptAt, null) : '',
      decorating: mode === 'decorate',
    };
  },
};

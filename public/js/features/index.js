/**
 * Feature registry (see js/feature-host.js). Add a feature by importing it
 * here and appending it to FEATURES; game.js never needs to change.
 * Order matters only for first-answer hooks (enterGate, query, ecologyOverride).
 */

import { questFlagsFeature } from './quest-flags-feature.js?v=17c6ef48';
import { hellFeature } from './hell-feature.js?v=3562d870';
import { resourceNodesFeature } from './resource-nodes-feature.js?v=3cd1a9fd';
import { questOffersFeature } from './quest-offers-feature.js?v=426eae01';
import { meditationFeature } from './meditation-feature.js?v=d70190c5';
import { teleportationFeature } from './teleportation-feature.js?v=d1c22deb';
import { racesFeature } from './races-feature.js?v=b2f5dde7';
import { mayhemFeature } from './mayhem-feature.js?v=affc3aef';
import { crownsFeature } from './crowns-feature.js?v=e65ecd01';
import { patchesFeature } from './patches-feature.js?v=ba2c9232';
import { foxesFeature } from './foxes-feature.js?v=ad436c8f';
import { heliKittiesFeature } from './heli-kitties-feature.js?v=1c91bf93';
import { homesFeature } from './homes-feature.js?v=8e0cbb5e';
import { rookAttackFeature } from './rook-attack-feature.js?v=1d370d8c';
import { streetFurnitureFeature } from './street-furniture-feature.js?v=a1c45949';
import { doorsFeature } from './doors-feature.js?v=7710fab8';
import { locationEventsFeature } from './location-events-feature.js?v=83799802';
import { puzzlesFeature } from './puzzles-feature.js?v=369cdd3c';
import { puzzleScenesFeature } from './puzzle-scenes-feature.js?v=13f6089f';
import { streetJobsFeature } from './street-jobs-feature.js?v=5e462451';
import { imaginationFeature } from './imagination-feature.js?v=e9f5767a';
import { supplyFeature } from './supply-feature.js?v=0d7b5aff';
import { giantIconsFeature } from './giant-icons-feature.js?v=aed003a0';
import { rubeFeature } from './rube-feature.js?v=aedd09d5';
import { unlearningFeature } from './unlearning-feature.js?v=5bb1e492';
import { dropsFeature } from './drops-feature.js?v=bafde3ce';
import { masterGardenFeature } from './master-garden-feature.js?v=06c0acac';
import { animalHusbandryFeature } from './animal-husbandry-feature.js?v=ad92af99';
import { questInstancesFeature } from './quest-instances-feature.js?v=b614ef80';
import { partySpacesFeature } from './party-spaces-feature.js?v=5634d9ee';
import { seasonsFeature } from './seasons-feature.js?v=2fc468cb';
import { cameraModeFeature } from './camera-mode-feature.js?v=35dc707a';
import { newxpFeature } from './newxp-feature.js?v=7d758ca9';
import { streetMinimapFeature } from './street-minimap-feature.js?v=640bcbbd';

export { questFlagsFeature };

export const FEATURES = [
  questFlagsFeature,
  hellFeature,
  resourceNodesFeature,
  questOffersFeature,
  meditationFeature,
  teleportationFeature,
  racesFeature,
  mayhemFeature,
  crownsFeature,
  patchesFeature,
  foxesFeature,
  heliKittiesFeature,
  homesFeature,
  rookAttackFeature,
  streetFurnitureFeature,
  doorsFeature,
  locationEventsFeature,
  puzzlesFeature,
  puzzleScenesFeature,
  streetJobsFeature,
  imaginationFeature,
  supplyFeature,
  giantIconsFeature,
  rubeFeature,
  unlearningFeature,
  dropsFeature,
  masterGardenFeature,
  animalHusbandryFeature,
  questInstancesFeature,
  partySpacesFeature,
  seasonsFeature,
  cameraModeFeature,
  newxpFeature,
  streetMinimapFeature,
];
import { smugglingFeature } from './smuggling-feature.js?v=414482d7'; FEATURES.push(smugglingFeature);
import { homeTowerFeature } from './home-tower-feature.js?v=589d9ea6'; FEATURES.push(homeTowerFeature);
import { secretSpotsFeature } from './secret-spots-feature.js?v=d2d2d1b2'; FEATURES.push(secretSpotsFeature);
import { musicblocksFeature } from './musicblocks-feature.js?v=c6b36aff'; FEATURES.push(musicblocksFeature);
import { shrineHintFeature } from './shrine-hint-feature.js?v=d4e35239'; FEATURES.push(shrineHintFeature);
import { towerRoomsFeature } from './tower-rooms-feature.js?v=d98d4e1a'; FEATURES.push(towerRoomsFeature);
import { midTowerFeature } from './mid-tower-feature.js?v=c4c6691d'; FEATURES.push(midTowerFeature);
import { treeDeathFeature } from './tree-death-feature.js?v=32aa8513'; FEATURES.push(treeDeathFeature);
import { enchantedForestFeature } from './enchanted-forest-feature.js?v=3366d013'; FEATURES.push(enchantedForestFeature);
import { jujuBanditsFeature } from './juju-bandits-feature.js?v=bfd9c7d5'; FEATURES.push(jujuBanditsFeature);
import { craftybotFeature } from './craftybot-feature.js?v=9ce45164'; FEATURES.push(craftybotFeature);
import { moodDecayFeature } from './mood-decay-feature.js?v=9b736ac4'; FEATURES.push(moodDecayFeature);
import { animalMoodFeature } from './animal-mood-feature.js?v=f92086d3'; FEATURES.push(animalMoodFeature);
import { butlerFeature } from './butler-feature.js?v=231c7679'; FEATURES.push(butlerFeature);
import { mailCourierFeature } from './mail-courier-feature.js?v=329e9b4a'; FEATURES.push(mailCourierFeature);
import { pouchFeature } from './elemental-pouch-feature.js?v=07a8c864'; FEATURES.push(pouchFeature);
import { bagsFeature } from './bags-feature.js?v=4d9f4c75'; FEATURES.push(bagsFeature);
import { hiSignsFeature } from './hi-signs-feature.js?v=abd7abfc'; FEATURES.push(hiSignsFeature);
import { gwendolynRoom23Feature } from './gwendolyn-room-23-feature.js?v=14796bfe'; FEATURES.push(gwendolynRoom23Feature);
import { cubimalRaceFeature } from './cubimal-race-feature.js?v=e8f2fbba'; FEATURES.push(cubimalRaceFeature);
import { symphoniousMaximusFeature } from './symphonious-maximus-feature.js?v=ec59e9f1'; FEATURES.push(symphoniousMaximusFeature);
import { hiddenFloorsFeature } from './hidden-floors-feature.js?v=fa76a629'; FEATURES.push(hiddenFloorsFeature);
// Glitch's Random Hole (items/random_hole.js): touch one and pop out of another on the same street.
import { randomHolesFeature } from './random-holes-feature.js?v=8e56ed74'; FEATURES.push(randomHolesFeature);
import { physicsChangersFeature } from './physics-changers-feature.js?v=560d7086'; FEATURES.push(physicsChangersFeature);
import { vicarsPeakFeature } from './vicars-peak-feature.js?v=4b75765f'; FEATURES.push(vicarsPeakFeature);
import { thornfadLettersFeature } from './thornfad-letters-feature.js?v=3ea9be00'; FEATURES.push(thornfadLettersFeature);
import { streetToysFeature } from './street-toys-feature.js?v=54a3d77d'; FEATURES.push(streetToysFeature);
import { koulatoJarsFeature } from './koulato-jars-feature.js?v=ad469f55'; FEATURES.push(koulatoJarsFeature);
// #927: a street script's trade with the player (Unnu Slight's dragon eats 80 Broccoli for a Ruby).
import { streetRewardsFeature } from './street-rewards-feature.js?v=03fd7f14'; FEATURES.push(streetRewardsFeature);
import { rebuiltRoomsFeature } from './rebuilt-rooms-feature.js?v=9449b92c'; FEATURES.push(rebuiltRoomsFeature);
// I441: the model homes, rebuilt show houses anybody may walk through (js/model-home.js).
import { modelHomeFeature } from './model-home-feature.js?v=b80afee6'; FEATURES.push(modelHomeFeature);
// I1391: sliding down the snowy roofs (js/roof-slide.js).
import { roofSlideFeature } from './roof-slide-feature.js?v=16a0e811'; FEATURES.push(roofSlideFeature);
import { quarterFeature } from './quarter-feature.js?v=45874bb2'; FEATURES.push(quarterFeature);
// #1536: Housing Style Showroom sandbox (inert outside ?showroom= practice copy; before treehouse-feature for treehouseHeld).
import { housingShowroomFeature } from './housing-showroom-feature.js?v=8b04a26a'; FEATURES.push(housingShowroomFeature);
import { treehouseFeature } from './treehouse-feature.js?v=5bd8590a'; FEATURES.push(treehouseFeature);
// Lane treehome1206: the Groddle Gazette, today's copy on one street, needed to buy a treehouse.
import { gazetteFeature } from './gazette-feature.js?v=b64c42eb'; FEATURES.push(gazetteFeature);
import { deadEndsFeature } from './dead-ends-feature.js?v=05b5af29'; FEATURES.push(deadEndsFeature);
import { interrogationRoomFeature } from './interrogation-room-feature.js?v=73157b91'; FEATURES.push(interrogationRoomFeature);
import { birthdayPartyFeature } from './birthday-party-feature.js?v=2aa9d2f4'; FEATURES.push(birthdayPartyFeature);
// The Key Ring (I740, ours, a Testers' Lab opt-in): keys, papers and tickets in one window, off the pack.
// I774 (ours, Austin 2026-12-24): where currants went and came from; kept for everyone, its window a Lab opt-in.
// I838 (ours): one piece of clothing made for a tester (js/made-for-you.js).
import { madeForYouFeature } from './made-for-you-feature.js?v=b282a26c'; FEATURES.push(madeForYouFeature);
import { currantsLedgerFeature } from './currants-ledger-feature.js?v=3cb0e6e0'; FEATURES.push(currantsLedgerFeature);
import { keyRingFeature } from './key-ring-feature.js?v=04dd01c8'; FEATURES.push(keyRingFeature);
// I780 (ours, Austin 2026-12-24): what the magic rock holds for a full pack slows you; a Lab opt-in.
import { encumberedFeature } from './encumbered-feature.js?v=41bfcb95'; FEATURES.push(encumberedFeature);
import { placesSignpostFeature } from './places-signpost-feature.js?v=a8bfc2be'; FEATURES.push(placesSignpostFeature);
// I1328 (ours, Austin 2026-12-30): two players swap homes; a Lab opt-in.
import { homeSwapFeature } from './home-swap-feature.js?v=0c8379fc'; FEATURES.push(homeSwapFeature);
import { testerLabFeature } from './tester-lab-feature.js?v=c0f9a99a'; FEATURES.push(testerLabFeature);
import { hostEventFeature } from './host-event-feature.js?v=fe0ccb59'; FEATURES.push(hostEventFeature);
import { finderFeature } from './finder-feature.js?v=ffee483c'; FEATURES.push(finderFeature);
import { towerFloorsFeature } from './tower-floors-feature.js?v=fe4832bf'; FEATURES.push(towerFloorsFeature);
import { subwayFeature } from './subway-feature.js?v=c6cb98d5'; FEATURES.push(subwayFeature);
import { vendorNpcsFeature } from './vendor-npcs-feature.js?v=6b004cd6'; FEATURES.push(vendorNpcsFeature);
import { powdersFeature } from './powders-feature.js?v=e3e9ec27'; FEATURES.push(powdersFeature);
import { itemVerbsFeature } from './item-verbs-feature.js?v=149999e5'; FEATURES.push(itemVerbsFeature);
import { artifactsFeature } from './artifacts-feature.js?v=1509b529'; FEATURES.push(artifactsFeature);
import { doorDrinkFeature } from './door-drink-feature.js?v=2c303865'; FEATURES.push(doorDrinkFeature);
import { buffTriggersFeature } from './buff-triggers-feature.js?v=becad3e8'; FEATURES.push(buffTriggersFeature);
import { snoConesFeature } from './sno-cones-feature.js?v=2812dbfa'; FEATURES.push(snoConesFeature);
import { bureaucraticHallsFeature } from './bureaucratic-halls-feature.js?v=0cdc8ee7'; FEATURES.push(bureaucraticHallsFeature);
import { potionsFeature } from './potions-feature.js?v=828824cf'; FEATURES.push(potionsFeature);
import { purpleJourneyFeature } from './purple-journey-feature.js?v=840137be'; FEATURES.push(purpleJourneyFeature);
import { smallItemsFeature } from './small-items-feature.js?v=d8826ee0'; FEATURES.push(smallItemsFeature);
import { crabsFeature } from './crabs-feature.js?v=1d4ef79b'; FEATURES.push(crabsFeature);
// G1245 (#661, ours): the Vine Radio on a home street, its Choose music sheet and its music.
import { radioFeature } from './vine-radio-feature.js?v=5d535615'; FEATURES.push(radioFeature);
import { fireDragonFeature } from './fire-dragon-feature.js?v=615be65b'; FEATURES.push(fireDragonFeature);
import { hellBarFeature } from './hell-bar-feature.js?v=21738f6e'; FEATURES.push(hellBarFeature);
import { machineRoomsFeature } from './machine-rooms-feature.js?v=daccfd53'; FEATURES.push(machineRoomsFeature);
import { gardenGuanoFeature } from './garden-guano-feature.js?v=b42cdbd5'; FEATURES.push(gardenGuanoFeature);
import { worldDropFeature } from './world-drop-feature.js?v=06596bcd'; FEATURES.push(worldDropFeature);
import { gardenNoticesFeature } from './garden-notices-feature.js?v=c4207f23'; FEATURES.push(gardenNoticesFeature);
import { soloFeatsFeature } from './solo-feats-feature.js?v=a30d2324'; FEATURES.push(soloFeatsFeature);
import { slashCommandsFeature } from './slash-commands-feature.js?v=4ef3aabe'; FEATURES.push(slashCommandsFeature);
import { hellTicketsFeature } from './hell-tickets-feature.js?v=6628d949'; FEATURES.push(hellTicketsFeature);
// Drinks on Naraka's high ledges (ours from footage, #965): a Spicy Grog in Panka Surazu, an Earthshaker in Mada Tamaha.
import { narakaDrinksFeature } from './naraka-drinks-feature.js?v=10fbf949'; FEATURES.push(narakaDrinksFeature);
import { packTreeVerbsFeature } from './pack-tree-verbs-feature.js?v=1ac110f8'; FEATURES.push(packTreeVerbsFeature);
import { packToolVerbsFeature } from './pack-tool-verbs-feature.js?v=819416b9'; FEATURES.push(packToolVerbsFeature);
import { streetSpiritsFeature } from './street-spirits-feature.js?v=b47f70cd'; FEATURES.push(streetSpiritsFeature);
import { mapRoutesFeature } from './map-routes-feature.js?v=0646f10d'; FEATURES.push(mapRoutesFeature);
import { swfFeature } from './swf-feature.js?v=5144e918'; FEATURES.push(swfFeature);
import { machineArtFeature } from './machine-art-feature.js?v=71fbc0ed'; FEATURES.push(machineArtFeature);
import { conversationsFeature } from './conversations-feature.js?v=d04f334b'; FEATURES.push(conversationsFeature);
import { quoinShardsFeature } from './quoin-shards-feature.js?v=bef8d81f'; FEATURES.push(quoinShardsFeature);
import { helpMineFeature } from './help-mine-feature.js?v=1e3522a7'; FEATURES.push(helpMineFeature);
import { familiarDialogFeature } from './familiar-dialog-feature.js?v=12472ae5'; FEATURES.push(familiarDialogFeature);
import { spiritLonelinessFeature } from './spirit-loneliness-feature.js?v=db02ea15'; FEATURES.push(spiritLonelinessFeature);
import { funpickleFeature } from './funpickle-feature.js?v=2512dfb0'; FEATURES.push(funpickleFeature);
import { qurazyFeature } from './qurazy-feature.js?v=290720c2'; FEATURES.push(qurazyFeature);
import { energyDecayFeature } from './energy-decay-feature.js?v=8ab2508e'; FEATURES.push(energyDecayFeature);
import { partyFeature } from './party-feature.js?v=98c57b76'; FEATURES.push(partyFeature);
import { sharedQuoinsFeature } from './shared-quoins-feature.js?v=f759c3ef'; FEATURES.push(sharedQuoinsFeature);
// #1710 (ours, idea I722): the Quoin Focus upgrade card: ignored kinds of quoin turn grey and stay on the street.
import { quoinFocusFeature } from './quoin-focus-feature.js?v=911a57a1'; FEATURES.push(quoinFocusFeature);
import { tradeFeature } from './trade-feature.js?v=47a65787'; FEATURES.push(tradeFeature);
import { ledgerFeature } from './ledger-feature.js?v=3cb69cfa'; FEATURES.push(ledgerFeature);
import { vendorFinderFeature } from './vendor-finder-feature.js?v=4dd84774'; FEATURES.push(vendorFinderFeature);
import { buddiesFeature } from './buddies-feature.js?v=920dbc2d'; FEATURES.push(buddiesFeature);
import { profilesFeature } from './profiles-feature.js?v=e5938308'; FEATURES.push(profilesFeature);
import { neighboursMpFeature } from './neighbours-mp-feature.js?v=e2742f62'; FEATURES.push(neighboursMpFeature);
import { questsMpFeature } from './quests-mp-feature.js?v=7966bc13'; FEATURES.push(questsMpFeature);
import { peatQuestMpFeature } from './peat-quest-mp-feature.js?v=869a0525'; FEATURES.push(peatQuestMpFeature);
import { groupsFeature } from './groups-feature.js?v=8de51980'; FEATURES.push(groupsFeature);
import { giftsFeature } from './gifts-feature.js?v=b7b48337'; FEATURES.push(giftsFeature);
import { auctionsFeature } from './auctions-feature.js?v=9d865366'; FEATURES.push(auctionsFeature);
import { playerMailFeature } from './player-mail-feature.js?v=c0e21333'; FEATURES.push(playerMailFeature);
import { followMpFeature } from './follow-mp-feature.js?v=20386cce'; FEATURES.push(followMpFeature);
import { summonMpFeature } from './summon-mp-feature.js?v=5b857176'; FEATURES.push(summonMpFeature);
import { greetersFeature } from './greeters-feature.js?v=76e324ad'; FEATURES.push(greetersFeature);
import { hogHaulMpFeature } from './hog-haul-mp-feature.js?v=cd9caf82'; FEATURES.push(hogHaulMpFeature);
import { dropsMpFeature } from './drops-mp-feature.js?v=37cff9cd'; FEATURES.push(dropsMpFeature);
import { gravesMpFeature } from './graves-mp-feature.js?v=9a591080'; FEATURES.push(gravesMpFeature);
import { doorKeysFeature } from './door-keys-feature.js?v=ca9ce872'; FEATURES.push(doorKeysFeature);
import { spiceStacksFeature } from './spice-stacks-feature.js?v=162fe54b'; FEATURES.push(spiceStacksFeature);
import { boardsMpFeature } from './boards-mp-feature.js?v=1b6016f6'; FEATURES.push(boardsMpFeature);
import { bugReportFeature } from './bug-report-feature.js?v=70941b4d'; FEATURES.push(bugReportFeature);
import { playerVerbsMpFeature } from './player-verbs-mp-feature.js?v=23cba765'; FEATURES.push(playerVerbsMpFeature);
import { snapsFeature } from './snaps-feature.js?v=98686532'; FEATURES.push(snapsFeature);
import { homeStreetMpFeature } from './home-street-mp-feature.js?v=56a5aafa'; FEATURES.push(homeStreetMpFeature);
import { homePoolMpFeature } from './home-pool-mp-feature.js?v=fe51d815'; FEATURES.push(homePoolMpFeature);
import { yardVerbsMpFeature } from './yard-verbs-mp-feature.js?v=dba962fd'; FEATURES.push(yardVerbsMpFeature);
import { homeMachinesFeature } from './home-machines-feature.js?v=a8573515'; FEATURES.push(homeMachinesFeature);
import { homeStorageFeature } from './home-storage-feature.js?v=173458a1'; FEATURES.push(homeStorageFeature);
// Austin 2026-12-19 (Explainer dec-19-quests-for-finished-features call 3): the Magic Rock's Make It Yours quest.
import { makeItYoursFeature } from './make-it-yours-feature.js?v=7e94f1bb'; FEATURES.push(makeItYoursFeature);
// Austin 2026-12-19 (Explainer dec-19-quests-for-finished-features call 1): the Magic Rock's Finding Your Way quest.
import { findingYourWayFeature } from './finding-your-way-feature.js?v=4bdda2e0'; FEATURES.push(findingYourWayFeature);
// Ours (ideas I353, I241): sit, lie down and nap on home furniture.
// Ours (I345): one search over the pack, its bags and everything kept at home.
import { itemFinderFeature } from './item-finder-feature.js?v=9c38db2f'; FEATURES.push(itemFinderFeature);
import { seatsFeature } from './seats-feature.js?v=1d70e629'; FEATURES.push(seatsFeature);
import { codeModeFeature } from './code-mode-feature.js?v=46a4e1a0'; FEATURES.push(codeModeFeature);
import { snapFrameFeature } from './snap-frame-feature.js?v=5aeb288d'; FEATURES.push(snapFrameFeature);
import { trophyInfoFeature } from './trophy-info-feature.js?v=f4d30f1f'; FEATURES.push(trophyInfoFeature);
import { homeLiveFeature } from './home-live-feature.js?v=a19baa3a'; FEATURES.push(homeLiveFeature);
import { findSellersFeature } from './find-sellers-feature.js?v=aacb1b14'; FEATURES.push(findSellersFeature);
import { questVerbsFeature } from './quest-verbs-feature.js?v=9b65e688'; FEATURES.push(questVerbsFeature);
import { itemVerbsMoreFeature } from './item-verbs-more-feature.js?v=d6451697'; FEATURES.push(itemVerbsMoreFeature);
import { yourLooksFeature } from './your-looks-feature.js?v=8f043560'; FEATURES.push(yourLooksFeature);
import { clothingSetsFeature } from './clothing-sets-feature.js?v=8b952390'; FEATURES.push(clothingSetsFeature);
import { questPinsFeature } from './quest-pins-feature.js?v=0e07d9a1'; FEATURES.push(questPinsFeature);
// I1357 (ours): Track this: what a project's part or a recipe takes, as a goal in Quests (js/make-goals.js).
import { makeGoalsFeature } from './make-goals-feature.js?v=e7c318e0'; FEATURES.push(makeGoalsFeature);
// Settings that follow the character (Austin 2026-12-19): Settings' switches, Decorate's grid, list sorts.
import { syncedPrefsFeature } from '../synced-prefs.js?v=6c3ac79c'; FEATURES.push(syncedPrefsFeature);
// A community map's own items, badges, recipes and quests in the game's systems: before the features that ask them.
import { mapRealFeature } from './map-real-feature.js?v=04373d0d'; FEATURES.push(mapRealFeature);
import { zoneEffectsFeature } from './zone-effects-feature.js?v=1a621240'; FEATURES.push(zoneEffectsFeature);
import { mapCreaturesFeature } from './map-creatures-feature.js?v=059d274f'; FEATURES.push(mapCreaturesFeature);
import { mapGadgetsFeature } from './map-gadgets-feature.js?v=e132d88f'; FEATURES.push(mapGadgetsFeature);
import { updateReadyFeature } from './update-ready-feature.js?v=64bd66d3'; FEATURES.push(updateReadyFeature);
import { butlerImFeature } from './butler-im-feature.js?v=86c3cb46'; FEATURES.push(butlerImFeature);
import { playerImFeature } from './player-im-feature.js?v=0e874ac7'; FEATURES.push(playerImFeature);
import { chatReactionsFeature } from './chat-reactions-feature.js?v=009b9d7b'; FEATURES.push(chatReactionsFeature);
import { chatThreadsFeature } from './chat-threads-feature.js?v=96a5500c'; FEATURES.push(chatThreadsFeature);
import { presenceMpFeature } from './presence-mp-feature.js?v=23678ced'; FEATURES.push(presenceMpFeature);
import { nameColourFeature } from './name-colour-feature.js?v=fb581c93'; FEATURES.push(nameColourFeature);
import { chatTypingFeature } from './chat-typing-feature.js?v=d3459827'; FEATURES.push(chatTypingFeature);
import { chatExtrasFeature } from './chat-extras-feature.js?v=22c396a0'; FEATURES.push(chatExtrasFeature);
import { chatSearchFeature } from './chat-search-feature.js?v=c8ebf6c7'; FEATURES.push(chatSearchFeature);
import { communityMpFeature } from './community-mp-feature.js?v=607fcc95'; FEATURES.push(communityMpFeature);
import { questPlateFeature } from './quest-plate-feature.js?v=8082b7d5'; FEATURES.push(questPlateFeature);
import { aggressiveHoeingFeature } from './aggressive-hoeing-feature.js?v=d044e6cf'; FEATURES.push(aggressiveHoeingFeature);
import { partyScrapingFeature } from './party-scraping-feature.js?v=e302e24b'; FEATURES.push(partyScrapingFeature);
import { gardenGnomeFeature } from './garden-gnome-feature.js?v=c7d41064'; FEATURES.push(gardenGnomeFeature);
// The staff pet cat (ours, Austin 2026-12-06): an administrator's Heli Kitty on their home street, online only.
import { petCatFeature } from './pet-cat-feature.js?v=1c9e4faf'; FEATURES.push(petCatFeature);
import { collectionTrophiesFeature } from './collection-trophies-feature.js?v=429d7a8f'; FEATURES.push(collectionTrophiesFeature);
import { recipeMemoryFeature } from './recipe-memory-feature.js?v=4d056343'; FEATURES.push(recipeMemoryFeature);
import { compoundDiscoveryFeature } from './compound-discovery-feature.js?v=cd993cd8'; FEATURES.push(compoundDiscoveryFeature);
import { sharedGardensFeature } from './shared-gardens-feature.js?v=8bbbe26b'; FEATURES.push(sharedGardensFeature);
import { sharedPatchesFeature } from './shared-patches-feature.js?v=70470423'; FEATURES.push(sharedPatchesFeature);
import { cubimalBattleFeature } from './cubimal-battle-feature.js?v=78f56ace'; FEATURES.push(cubimalBattleFeature);
import { chatPurgeFeature } from './chat-purge-feature.js?v=cb6c250d'; FEATURES.push(chatPurgeFeature);
import { streetFixesFeature } from './street-fixes-feature.js?v=43447c1e'; FEATURES.push(streetFixesFeature);
// Lane apttower (Austin 2026-12-12, ours): a restored apartment tower's street and lobby (its street project is street-jobs').
import { apartmentTowerRestoreFeature } from './apartment-tower-restore-feature.js?v=4da4e355'; FEATURES.push(apartmentTowerRestoreFeature);
// Lane upkeep (js/upkeep.js): the running cleanup's dirt, laid after the tower look above has put the tower in place.
import { upkeepFeature } from './upkeep-feature.js?v=25067c76'; FEATURES.push(upkeepFeature);
import { skillBubblesFeature } from './skill-bubbles-feature.js?v=a22226e6'; FEATURES.push(skillBubblesFeature);
// G947 (M3): crews on a home street (help mine, help dig); answers help-mine-feature's queries there.
import { homeCrewMpFeature } from './home-crew-mp-feature.js?v=952a44d5'; FEATURES.push(homeCrewMpFeature);
// TODAYCARD: the start card's Today panel and nudge for a returning player (asks solo-feats for startCardFeat).
import { startTodayFeature } from './start-today-feature.js?v=64be0551'; FEATURES.push(startTodayFeature);
// G1312: a finished Group Hall's street, members only, entered from its lot (street-jobs-feature).
import { groupHallStreetFeature } from './group-hall-street-feature.js?v=7c284026'; FEATURES.push(groupHallStreetFeature);
// Austin 2026-12-02: the hall work stays off for players until released (js/group-hall-lot.js HALL_FEATURES).
import { hallGatedFeature } from '../group-hall-lot.js?v=12bd1d08';
// Lane hallsocial1203: a group hall's room to decorate together, its cabinet, its members' shop, the open house and Go to my hall (ours).
import { groupHallSocialFeature } from './group-hall-social-feature.js?v=6b354973'; FEATURES.push(hallGatedFeature(groupHallSocialFeature));
// Lane hallbooks1203 (ours): Books bound from notes, and a Group Hall's Bookcase and charter wall.
import { hallBooksFeature } from './hall-books-feature.js?v=705a6a76'; FEATURES.push(hallGatedFeature(hallBooksFeature));
// Lane library408 (ours, I408): a Group Hall's Library: its Annex (or build stage) on the hall street and its reading room's bays.
import { hallLibraryFeature } from './hall-library-feature.js?v=3efab697'; FEATURES.push(hallGatedFeature(hallLibraryFeature));
// Lane hallgoals (ours): a group hall's weekly Giant's Request board and its mystery seed (off unless the goals are on too).
import { hallGoalsFeature } from './hall-goals-feature.js?v=bca24ab5'; FEATURES.push(hallGatedFeature(hallGoalsFeature));
// Austin 2026-12-19 (Explainer dec-19-quests-for-finished-features call 2): the Magic Rock's Group Hall tour.
import { hallTourFeature } from './hall-tour-feature.js?v=30f4059d'; FEATURES.push(hallGatedFeature(hallTourFeature));
// Lane hallident (ours): a group's bank and vault, the hall's shared hopper, the crest and the ID card (stage 3, off by default).
import { hallExtrasFeature } from './hall-extras-feature.js?v=422edf6f'; FEATURES.push(hallGatedFeature(hallExtrasFeature));
// I1226 (ours): the hall's sign outside says who the group is and how to join.
import { hallSignAboutFeature } from './hall-sign-about-feature.js?v=ccb8782f'; FEATURES.push(hallGatedFeature(hallSignAboutFeature));
// I414 (ours): the hall's guestbook on its stand in the Hall Room, and at the hall's front.
import { hallGuestbookFeature } from './hall-guestbook-feature.js?v=1f1d667e'; FEATURES.push(hallGatedFeature(hallGuestbookFeature));
// I948 (ours): the Hall Radio, which everyone in the Hall Room hears together.
import { hallRadioFeature } from './hall-radio-feature.js?v=6185ebaf'; FEATURES.push(hallGatedFeature(hallRadioFeature));
// The same guestbook on the ground floor of a player's Tower (Austin 2026-12-28).
import { towerGuestbookFeature } from './tower-guestbook-feature.js?v=603948f6'; FEATURES.push(towerGuestbookFeature);
// Lane hallshrine (stage 2A, ours): a group hall's shrine to the Giant its members vote for, group favor and its perks.
import { groupHallShrineFeature } from './group-hall-shrine-feature.js?v=7161bc27'; FEATURES.push(hallGatedFeature(groupHallShrineFeature));
// Community maps (phase A): a player's own map plays sealed (its own streets only), no quests, no Rook.
import { communityMapFeature } from './community-map-feature.js?v=7aa19ca1'; FEATURES.push(communityMapFeature);
// COMMUNITY MAPS: a map's entrance on a street of Ur, and the way out on the map (js/map-gates.js).
import { mapGateFeature } from './map-gate-feature.js?v=8ca25e8d'; FEATURES.push(mapGateFeature);
// G683: the Moving Box (ready: nothing packs one yet), shown and unpacked in your house.
import { movingBoxFeature } from './moving-box-feature.js?v=5df67ea5'; FEATURES.push(movingBoxFeature);
// Links to items and places in chat (Create Link for Chat: the pack card, the Map's street menu).
import { chatGameLinksFeature } from './chat-game-links-feature.js?v=5c1bc75f'; FEATURES.push(chatGameLinksFeature);
// Snap cards in chat (ours, Austin 2026-12-13): a click on one opens the Snap over the game (js/snap-links.js).
import { chatSnapsFeature } from './chat-snaps-feature.js?v=bc948165'; FEATURES.push(chatSnapsFeature);
// Videos in chat (W523): a card plays in a window over the game (js/chat-video.js).
import { chatVideoFeature } from './chat-video-feature.js?v=9937d76a'; FEATURES.push(chatVideoFeature);
// The Giant's Gut lets you out with a BURP (location.js 289-299).
import { gutBurpFeature } from './gut-burp-feature.js?v=468f0a76'; FEATURES.push(gutBurpFeature);
// The New Day screen's look back at yesterday (inc_daily_history.js): the day's record, kept in the save.
import { dailyHistoryFeature } from './daily-history-feature.js?v=c11a64ea'; FEATURES.push(dailyHistoryFeature);
// Tend-verb bubbles (AIVManager.as): Feed, Pet, Water... over the animal or tree the mouse is on.
import { tendBubblesFeature } from './tend-bubbles-feature.js?v=893daabe'; FEATURES.push(tendBubblesFeature);
// #854: Jump off the balcony of an apartment, onto its tower's street (ours).
import { balconyJumpFeature } from './balcony-jump-feature.js?v=5496e160'; FEATURES.push(balconyJumpFeature);
// R64: Glitch's pickup rules for notes on a greeting street, the Cup of Water, the Faded Heart and the Conch.
import { groundRulesFeature } from './ground-rules-feature.js?v=5539eab9'; FEATURES.push(groundRulesFeature);
// #861: "You discover a useful new item!": the first of a class in the pack (items_added 602-629).
import { itemDiscoveryFeature } from './item-discovery-feature.js?v=7ddbb5fe'; FEATURES.push(itemDiscoveryFeature);
// I378 (#1043): released animals on the Quarter's lot blocks, the same for everyone online (realtime server home_pets.go).
import { quarterPetsMpFeature } from './quarter-pets-mp-feature.js?v=742cd36f'; FEATURES.push(quarterPetsMpFeature);
// #1257: Glitchmas Crackers pulled between players online, settled by the realtime server (cracker.go).
import { crackerMpFeature } from './cracker-mp-feature.js?v=9c05ec40'; FEATURES.push(crackerMpFeature);
// The screen rooks of a Rook attack: rooks scratch and peck the screen, the damage heals (RookManager.as; asks rook-attack for rookScreenState).
import { rookScratchFeature } from './rook-scratch-feature.js?v=883fd203'; FEATURES.push(rookScratchFeature);
import { chickenScareFeature } from './chicken-scare-feature.js?v=cef726ae'; FEATURES.push(chickenScareFeature);
import { gameTeleporterFeature } from './game-teleporter-feature.js?v=8ba7def9'; FEATURES.push(gameTeleporterFeature);
import { levelUpMpFeature } from './level-up-mp-feature.js?v=22659e6d'; FEATURES.push(levelUpMpFeature);
import { badgeNewsMpFeature } from './badge-news-mp-feature.js?v=d11bba6d'; FEATURES.push(badgeNewsMpFeature); // I820
import { restartNoticeFeature } from './restart-notice-feature.js?v=2b4c2d8a'; FEATURES.push(restartNoticeFeature); // I823
// G982 Pot Luck Day, part A: the chicken costumes (after seasons-feature, whose seasonOn it asks).
import { potLuckFeature } from './pot-luck-feature.js?v=52fd48ed'; FEATURES.push(potLuckFeature);
import { potLuckFeastFeature } from './pot-luck-feast-feature.js?v=0e172605'; FEATURES.push(potLuckFeastFeature);
// G1009 Thanksgiving Day's feast: eat-in-place piles of the week's table food (asks pot-luck-feast for its counts).
import { feastDayFeature } from './feast-day-feature.js?v=c9528554'; FEATURES.push(feastDayFeature);
// G1375 Light the Glitchmas Tree: the town tree project on Groddle Forest Junction (runs through street-jobs' projectApi).
import { glitchmasTreeFeature } from './glitchmas-tree-feature.js?v=3fed901f'; FEATURES.push(glitchmasTreeFeature);
// G1375 slice 2: the Glitchmas Tree keepsake in a home (Light up / Lights out, its lights over the night).
import { glitchmasKeepsakeFeature } from './glitchmas-keepsake-feature.js?v=01d7a2f1'; FEATURES.push(glitchmasKeepsakeFeature);
// #1173 (ours): Light the fire / Put out the fire on a Fireplace in your own home (js/home-fireplace.js).
import { fireplaceFeature } from './fireplace-feature.js?v=89dad854'; FEATURES.push(fireplaceFeature);
import { calendarFeature } from './calendar-feature.js?v=0ad817ab'; FEATURES.push(calendarFeature);
// G1195 Happy New Ur: the countdown at the Groddle midnights of December 31, the show and the party street.
import { newUrFeature } from './new-ur-feature.js?v=34b6333e'; FEATURES.push(newUrFeature);
import { newUrPartyFeature } from './new-ur-party-feature.js?v=43d788dc'; FEATURES.push(newUrPartyFeature);
import { newUrTableFeature } from './new-ur-table-feature.js?v=e615a0e8'; FEATURES.push(newUrTableFeature);
import { catFetchFeature } from './cat-fetch-feature.js?v=983e4418'; FEATURES.push(catFetchFeature); // I1393: fetch with the giant cat in the Giant Living Room
// Meteor showers and lone shooting stars in the night sky (ours): started from the console, synced by the server.
import { meteorShowerFeature } from './meteor-shower-feature.js?v=5a979b04'; FEATURES.push(meteorShowerFeature);
import { rooftopFeature } from './rooftop-feature.js?v=a00eaa67'; FEATURES.push(rooftopFeature);
// SKY ORB (ours, Austin 2026-12-12): a sun and moon crossing the sky with the clock, for everyone (Settings turns it off).
import { skyOrbFeature } from './sky-orb-feature.js?v=df7e9868'; FEATURES.push(skyOrbFeature);
// #949: the Extremely Rare Items Vendor on Haqiq Cedony at night (ours): solo by the clock, online the server's word.
import { rareVendorFeature } from './rare-vendor-feature.js?v=c6e3f6fd'; FEATURES.push(rareVendorFeature);
// I829: online, everybody on the street sees the Rube, Juju Bandit, mail Frog or Smuggler who came to somebody else.
import { streetVisitorsFeature } from './street-visitors-feature.js?v=d131e32a'; FEATURES.push(streetVisitorsFeature);
// Austin 2026-12-09: the rare vendor's counted rows (99 Imitation Grichmas Yetis): solo per save, online the world's.
import { rareStockFeature } from './rare-stock-feature.js?v=34c45d29'; FEATURES.push(rareStockFeature);
// Lane climblab (ours): the climb lab's wall, rope and panel, only on the lab street (?climblab=).
import { climbLabFeature } from './climb-lab-feature.js?v=4211e5b0'; FEATURES.push(climbLabFeature);
// I699 (ours): the Big Toolbox and its quest, Every Tool in the Box (js/big-toolbox.js).
import { bigToolboxFeature } from './big-toolbox-feature.js?v=d7aca6f8'; FEATURES.push(bigToolboxFeature);
// A Day's Work: Tiny Speck's unfinished quest of four things in one game day (js/days-work-quest.js).
import { daysWorkFeature } from './days-work-feature.js?v=1b509f32'; FEATURES.push(daysWorkFeature);
// I787: how many others online have the same crowd quest, and a button that asks in Global Chat (js/crowd-quests.js).
import { crowdQuestsFeature } from './crowd-quests-feature.js?v=95c6f489'; FEATURES.push(crowdQuestsFeature);
// I465, I574 (ours): break a compound down, and cook with what is in the Refrigerator (js/making.js).
import { makingBreakdownFeature } from './making-breakdown-feature.js?v=79a93b5b'; FEATURES.push(makingBreakdownFeature);
import { makingLarderFeature } from './making-larder-feature.js?v=5e59d6db'; FEATURES.push(makingLarderFeature);
// I893: your own private names for your homes (js/home-names.js).
import { homeNamesFeature } from './home-names-feature.js?v=f3d83a79'; FEATURES.push(homeNamesFeature);
// I847: how many animals live on your home street, and how many fit (js/home-animals.js).
import { homeAnimalsFeature } from './home-animals-feature.js?v=ba288e65'; FEATURES.push(homeAnimalsFeature);
// I779 (ours): what was just sold to a vendor can be bought back (js/vendor-buyback.js).
import { vendorBuybackFeature } from '../vendor-buyback.js?v=792683fc'; FEATURES.push(vendorBuybackFeature);
// I870: up to ten favorite streets with a heart on the Map (js/map-hearts.js); after map-routes, whose stops and pin they keep off.
import { mapHeartsFeature } from './map-hearts-feature.js?v=a49a96fd'; FEATURES.push(mapHeartsFeature);
import { smallPotionFeature } from './small-potion-feature.js?v=3ad70e19'; FEATURES.push(smallPotionFeature);
// I1083 to I1085: the circle and amount at the meter that changed, the numbers that count and Classic's face (js/stat-burst.js).
// After the idle drains: it reads what the idle drains above took this frame (street objects, realtime and the backup stay last).
import { statBurstFeature } from './stat-burst-feature.js?v=8ac0928a'; FEATURES.push(statBurstFeature);
import { streetObjectsFeature } from './street-objects-feature.js?v=73d3b0b4'; FEATURES.push(streetObjectsFeature);
import { realtimeFeature } from './realtime-feature.js?v=dbd537bc'; FEATURES.push(realtimeFeature);
import { accountBackupFeature } from './account-backup-feature.js?v=de58130e'; FEATURES.push(accountBackupFeature);

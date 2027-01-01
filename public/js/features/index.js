/**
 * Feature registry (see js/feature-host.js). Add a feature by importing it
 * here and appending it to FEATURES; game.js never needs to change.
 * Order matters only for first-answer hooks (enterGate, query, ecologyOverride).
 */

import { questFlagsFeature } from './quest-flags-feature.js?v=17c6ef48';
import { hellFeature } from './hell-feature.js?v=e366e492';
import { resourceNodesFeature } from './resource-nodes-feature.js?v=d532ddc1';
import { questOffersFeature } from './quest-offers-feature.js?v=3f59a28b';
import { meditationFeature } from './meditation-feature.js?v=5989267b';
import { teleportationFeature } from './teleportation-feature.js?v=394ffd1b';
import { racesFeature } from './races-feature.js?v=bf2b494f';
import { mayhemFeature } from './mayhem-feature.js?v=780c0218';
import { crownsFeature } from './crowns-feature.js?v=4d5bd699';
import { patchesFeature } from './patches-feature.js?v=8c4f8394';
import { foxesFeature } from './foxes-feature.js?v=68d514bf';
import { heliKittiesFeature } from './heli-kitties-feature.js?v=1fa4f070';
import { homesFeature } from './homes-feature.js?v=4321a9af';
import { rookAttackFeature } from './rook-attack-feature.js?v=251a173c';
import { streetFurnitureFeature } from './street-furniture-feature.js?v=aec0e776';
import { doorsFeature } from './doors-feature.js?v=03ac4713';
import { locationEventsFeature } from './location-events-feature.js?v=bc0c8dbd';
import { puzzlesFeature } from './puzzles-feature.js?v=a29bae34';
import { puzzleScenesFeature } from './puzzle-scenes-feature.js?v=74618a2f';
import { streetJobsFeature } from './street-jobs-feature.js?v=94ea8a64';
import { imaginationFeature } from './imagination-feature.js?v=29b4c864';
import { supplyFeature } from './supply-feature.js?v=08da20a5';
import { giantIconsFeature } from './giant-icons-feature.js?v=f1ce164a';
import { rubeFeature } from './rube-feature.js?v=9c4c02e2';
import { unlearningFeature } from './unlearning-feature.js?v=328e7332';
import { dropsFeature } from './drops-feature.js?v=c40e34ad';
import { masterGardenFeature } from './master-garden-feature.js?v=53bd4a6a';
import { animalHusbandryFeature } from './animal-husbandry-feature.js?v=4abd78f7';
import { questInstancesFeature } from './quest-instances-feature.js?v=540f36ef';
import { partySpacesFeature } from './party-spaces-feature.js?v=ff4ff839';
import { seasonsFeature } from './seasons-feature.js?v=c55db3d9';
import { cameraModeFeature } from './camera-mode-feature.js?v=a55a475e';
import { newxpFeature } from './newxp-feature.js?v=07d4f7bf';
import { streetMinimapFeature } from './street-minimap-feature.js?v=daff7d64';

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
import { smugglingFeature } from './smuggling-feature.js?v=7410462c'; FEATURES.push(smugglingFeature);
import { homeTowerFeature } from './home-tower-feature.js?v=e22c7b16'; FEATURES.push(homeTowerFeature);
import { secretSpotsFeature } from './secret-spots-feature.js?v=09e622cd'; FEATURES.push(secretSpotsFeature);
import { musicblocksFeature } from './musicblocks-feature.js?v=225654f1'; FEATURES.push(musicblocksFeature);
import { shrineHintFeature } from './shrine-hint-feature.js?v=64715f41'; FEATURES.push(shrineHintFeature);
import { towerRoomsFeature } from './tower-rooms-feature.js?v=b062ff38'; FEATURES.push(towerRoomsFeature);
import { midTowerFeature } from './mid-tower-feature.js?v=656c63de'; FEATURES.push(midTowerFeature);
import { treeDeathFeature } from './tree-death-feature.js?v=b463b0b3'; FEATURES.push(treeDeathFeature);
import { enchantedForestFeature } from './enchanted-forest-feature.js?v=ab74a720'; FEATURES.push(enchantedForestFeature);
import { jujuBanditsFeature } from './juju-bandits-feature.js?v=966562e5'; FEATURES.push(jujuBanditsFeature);
import { craftybotFeature } from './craftybot-feature.js?v=0f6ead31'; FEATURES.push(craftybotFeature);
import { moodDecayFeature } from './mood-decay-feature.js?v=3082f4c6'; FEATURES.push(moodDecayFeature);
import { animalMoodFeature } from './animal-mood-feature.js?v=9f404e88'; FEATURES.push(animalMoodFeature);
import { butlerFeature } from './butler-feature.js?v=4b66dcce'; FEATURES.push(butlerFeature);
import { mailCourierFeature } from './mail-courier-feature.js?v=58da0b35'; FEATURES.push(mailCourierFeature);
import { pouchFeature } from './elemental-pouch-feature.js?v=bbf27f97'; FEATURES.push(pouchFeature);
import { bagsFeature } from './bags-feature.js?v=64056475'; FEATURES.push(bagsFeature);
import { hiSignsFeature } from './hi-signs-feature.js?v=7e0aa4dd'; FEATURES.push(hiSignsFeature);
import { gwendolynRoom23Feature } from './gwendolyn-room-23-feature.js?v=76a4cb20'; FEATURES.push(gwendolynRoom23Feature);
import { cubimalRaceFeature } from './cubimal-race-feature.js?v=85755f95'; FEATURES.push(cubimalRaceFeature);
import { symphoniousMaximusFeature } from './symphonious-maximus-feature.js?v=515c02ad'; FEATURES.push(symphoniousMaximusFeature);
import { hiddenFloorsFeature } from './hidden-floors-feature.js?v=ba054cc8'; FEATURES.push(hiddenFloorsFeature);
// Glitch's Random Hole (items/random_hole.js): touch one and pop out of another on the same street.
import { randomHolesFeature } from './random-holes-feature.js?v=158bde33'; FEATURES.push(randomHolesFeature);
import { physicsChangersFeature } from './physics-changers-feature.js?v=d7219505'; FEATURES.push(physicsChangersFeature);
import { vicarsPeakFeature } from './vicars-peak-feature.js?v=1f0e8fdf'; FEATURES.push(vicarsPeakFeature);
import { thornfadLettersFeature } from './thornfad-letters-feature.js?v=d4134893'; FEATURES.push(thornfadLettersFeature);
import { streetToysFeature } from './street-toys-feature.js?v=0feca07b'; FEATURES.push(streetToysFeature);
import { koulatoJarsFeature } from './koulato-jars-feature.js?v=514e6013'; FEATURES.push(koulatoJarsFeature);
// #927: a street script's trade with the player (Unnu Slight's dragon eats 80 Broccoli for a Ruby).
import { streetRewardsFeature } from './street-rewards-feature.js?v=896d09f0'; FEATURES.push(streetRewardsFeature);
import { rebuiltRoomsFeature } from './rebuilt-rooms-feature.js?v=47fe5a3a'; FEATURES.push(rebuiltRoomsFeature);
// I441: the model homes, rebuilt show houses anybody may walk through (js/model-home.js).
import { modelHomeFeature } from './model-home-feature.js?v=bff6cea4'; FEATURES.push(modelHomeFeature);
// I1391: sliding down the snowy roofs (js/roof-slide.js).
import { roofSlideFeature } from './roof-slide-feature.js?v=e13bfc11'; FEATURES.push(roofSlideFeature);
import { quarterFeature } from './quarter-feature.js?v=b5208033'; FEATURES.push(quarterFeature);
// #1536: Housing Style Showroom sandbox (inert outside ?showroom= practice copy; before treehouse-feature for treehouseHeld).
import { housingShowroomFeature } from './housing-showroom-feature.js?v=d061dbdf'; FEATURES.push(housingShowroomFeature);
import { treehouseFeature } from './treehouse-feature.js?v=f2bd8fb5'; FEATURES.push(treehouseFeature);
// Lane treehome1206: the Groddle Gazette, today's copy on one street, needed to buy a treehouse.
import { gazetteFeature } from './gazette-feature.js?v=c4a505b2'; FEATURES.push(gazetteFeature);
import { deadEndsFeature } from './dead-ends-feature.js?v=c11a641a'; FEATURES.push(deadEndsFeature);
import { interrogationRoomFeature } from './interrogation-room-feature.js?v=c71ee92b'; FEATURES.push(interrogationRoomFeature);
import { birthdayPartyFeature } from './birthday-party-feature.js?v=19d14dea'; FEATURES.push(birthdayPartyFeature);
// The Key Ring (I740, ours, a Testers' Lab opt-in): keys, papers and tickets in one window, off the pack.
// I774 (ours, Austin 2026-12-24): where currants went and came from; kept for everyone, its window a Lab opt-in.
// I838 (ours): one piece of clothing made for a tester (js/made-for-you.js).
import { madeForYouFeature } from './made-for-you-feature.js?v=40e04081'; FEATURES.push(madeForYouFeature);
import { currantsLedgerFeature } from './currants-ledger-feature.js?v=2ab0e74b'; FEATURES.push(currantsLedgerFeature);
import { keyRingFeature } from './key-ring-feature.js?v=adc86c51'; FEATURES.push(keyRingFeature);
// I780 (ours, Austin 2026-12-24): what the magic rock holds for a full pack slows you; a Lab opt-in.
import { encumberedFeature } from './encumbered-feature.js?v=c1862bba'; FEATURES.push(encumberedFeature);
import { placesSignpostFeature } from './places-signpost-feature.js?v=06dcafc1'; FEATURES.push(placesSignpostFeature);
// I1328 (ours, Austin 2026-12-30): two players swap homes; a Lab opt-in.
import { homeSwapFeature } from './home-swap-feature.js?v=ddaf385a'; FEATURES.push(homeSwapFeature);
import { testerLabFeature } from './tester-lab-feature.js?v=0bdb795d'; FEATURES.push(testerLabFeature);
import { hostEventFeature } from './host-event-feature.js?v=ea2da057'; FEATURES.push(hostEventFeature);
import { finderFeature } from './finder-feature.js?v=8e440bab'; FEATURES.push(finderFeature);
import { towerFloorsFeature } from './tower-floors-feature.js?v=4099efbe'; FEATURES.push(towerFloorsFeature);
import { subwayFeature } from './subway-feature.js?v=bdc5f236'; FEATURES.push(subwayFeature);
import { vendorNpcsFeature } from './vendor-npcs-feature.js?v=46085549'; FEATURES.push(vendorNpcsFeature);
import { powdersFeature } from './powders-feature.js?v=0029969a'; FEATURES.push(powdersFeature);
import { itemVerbsFeature } from './item-verbs-feature.js?v=51c01c87'; FEATURES.push(itemVerbsFeature);
import { artifactsFeature } from './artifacts-feature.js?v=82348103'; FEATURES.push(artifactsFeature);
import { doorDrinkFeature } from './door-drink-feature.js?v=75f49b7d'; FEATURES.push(doorDrinkFeature);
import { buffTriggersFeature } from './buff-triggers-feature.js?v=f5f95120'; FEATURES.push(buffTriggersFeature);
import { snoConesFeature } from './sno-cones-feature.js?v=1cdeca48'; FEATURES.push(snoConesFeature);
import { bureaucraticHallsFeature } from './bureaucratic-halls-feature.js?v=0e997231'; FEATURES.push(bureaucraticHallsFeature);
import { potionsFeature } from './potions-feature.js?v=d0be3c15'; FEATURES.push(potionsFeature);
import { purpleJourneyFeature } from './purple-journey-feature.js?v=0bf4d6a3'; FEATURES.push(purpleJourneyFeature);
import { smallItemsFeature } from './small-items-feature.js?v=743e2a06'; FEATURES.push(smallItemsFeature);
import { crabsFeature } from './crabs-feature.js?v=05f3bed1'; FEATURES.push(crabsFeature);
// G1245 (#661, ours): the Vine Radio on a home street, its Choose music sheet and its music.
import { radioFeature } from './vine-radio-feature.js?v=fd312710'; FEATURES.push(radioFeature);
import { fireDragonFeature } from './fire-dragon-feature.js?v=372849d3'; FEATURES.push(fireDragonFeature);
import { hellBarFeature } from './hell-bar-feature.js?v=5e532bf5'; FEATURES.push(hellBarFeature);
import { machineRoomsFeature } from './machine-rooms-feature.js?v=097d8c8a'; FEATURES.push(machineRoomsFeature);
import { gardenGuanoFeature } from './garden-guano-feature.js?v=702cfbe2'; FEATURES.push(gardenGuanoFeature);
import { worldDropFeature } from './world-drop-feature.js?v=38e8cb0d'; FEATURES.push(worldDropFeature);
import { gardenNoticesFeature } from './garden-notices-feature.js?v=46c2ac38'; FEATURES.push(gardenNoticesFeature);
import { soloFeatsFeature } from './solo-feats-feature.js?v=d315f3aa'; FEATURES.push(soloFeatsFeature);
import { slashCommandsFeature } from './slash-commands-feature.js?v=b9347cbc'; FEATURES.push(slashCommandsFeature);
import { hellTicketsFeature } from './hell-tickets-feature.js?v=673c2add'; FEATURES.push(hellTicketsFeature);
// Drinks on Naraka's high ledges (ours from footage, #965): a Spicy Grog in Panka Surazu, an Earthshaker in Mada Tamaha.
import { narakaDrinksFeature } from './naraka-drinks-feature.js?v=821f819d'; FEATURES.push(narakaDrinksFeature);
import { packTreeVerbsFeature } from './pack-tree-verbs-feature.js?v=54f4e457'; FEATURES.push(packTreeVerbsFeature);
import { packToolVerbsFeature } from './pack-tool-verbs-feature.js?v=39fe192f'; FEATURES.push(packToolVerbsFeature);
import { streetSpiritsFeature } from './street-spirits-feature.js?v=b2455754'; FEATURES.push(streetSpiritsFeature);
import { mapRoutesFeature } from './map-routes-feature.js?v=ab91b89c'; FEATURES.push(mapRoutesFeature);
import { swfFeature } from './swf-feature.js?v=8ef13796'; FEATURES.push(swfFeature);
import { machineArtFeature } from './machine-art-feature.js?v=f5a9929a'; FEATURES.push(machineArtFeature);
import { conversationsFeature } from './conversations-feature.js?v=2a5e91f0'; FEATURES.push(conversationsFeature);
import { quoinShardsFeature } from './quoin-shards-feature.js?v=bef8d81f'; FEATURES.push(quoinShardsFeature);
import { helpMineFeature } from './help-mine-feature.js?v=fd4069a8'; FEATURES.push(helpMineFeature);
import { familiarDialogFeature } from './familiar-dialog-feature.js?v=12472ae5'; FEATURES.push(familiarDialogFeature);
import { spiritLonelinessFeature } from './spirit-loneliness-feature.js?v=c20d8efb'; FEATURES.push(spiritLonelinessFeature);
import { funpickleFeature } from './funpickle-feature.js?v=a3c9f12a'; FEATURES.push(funpickleFeature);
import { qurazyFeature } from './qurazy-feature.js?v=4e0a33d2'; FEATURES.push(qurazyFeature);
import { energyDecayFeature } from './energy-decay-feature.js?v=b96df847'; FEATURES.push(energyDecayFeature);
import { partyFeature } from './party-feature.js?v=a7abcbf5'; FEATURES.push(partyFeature);
import { sharedQuoinsFeature } from './shared-quoins-feature.js?v=f759c3ef'; FEATURES.push(sharedQuoinsFeature);
// #1710 (ours, idea I722): the Quoin Focus upgrade card: ignored kinds of quoin turn grey and stay on the street.
import { quoinFocusFeature } from './quoin-focus-feature.js?v=32b8f0fe'; FEATURES.push(quoinFocusFeature);
import { tradeFeature } from './trade-feature.js?v=69923126'; FEATURES.push(tradeFeature);
import { ledgerFeature } from './ledger-feature.js?v=3cb69cfa'; FEATURES.push(ledgerFeature);
import { vendorFinderFeature } from './vendor-finder-feature.js?v=dfcd7f9e'; FEATURES.push(vendorFinderFeature);
import { buddiesFeature } from './buddies-feature.js?v=100aac6e'; FEATURES.push(buddiesFeature);
import { profilesFeature } from './profiles-feature.js?v=d50a5618'; FEATURES.push(profilesFeature);
import { neighboursMpFeature } from './neighbours-mp-feature.js?v=6a728f0e'; FEATURES.push(neighboursMpFeature);
import { questsMpFeature } from './quests-mp-feature.js?v=66df8dc8'; FEATURES.push(questsMpFeature);
import { peatQuestMpFeature } from './peat-quest-mp-feature.js?v=70ab4bc5'; FEATURES.push(peatQuestMpFeature);
import { groupsFeature } from './groups-feature.js?v=5d25d82c'; FEATURES.push(groupsFeature);
import { giftsFeature } from './gifts-feature.js?v=9743b7d7'; FEATURES.push(giftsFeature);
import { auctionsFeature } from './auctions-feature.js?v=4fdd4c04'; FEATURES.push(auctionsFeature);
import { playerMailFeature } from './player-mail-feature.js?v=e7d2d6f4'; FEATURES.push(playerMailFeature);
import { followMpFeature } from './follow-mp-feature.js?v=8fb1190d'; FEATURES.push(followMpFeature);
import { summonMpFeature } from './summon-mp-feature.js?v=49f8251b'; FEATURES.push(summonMpFeature);
import { greetersFeature } from './greeters-feature.js?v=187a5c8a'; FEATURES.push(greetersFeature);
import { hogHaulMpFeature } from './hog-haul-mp-feature.js?v=3a63be1f'; FEATURES.push(hogHaulMpFeature);
import { dropsMpFeature } from './drops-mp-feature.js?v=2ba55229'; FEATURES.push(dropsMpFeature);
import { gravesMpFeature } from './graves-mp-feature.js?v=65028c7e'; FEATURES.push(gravesMpFeature);
import { doorKeysFeature } from './door-keys-feature.js?v=ca9ce872'; FEATURES.push(doorKeysFeature);
import { spiceStacksFeature } from './spice-stacks-feature.js?v=b8c7544d'; FEATURES.push(spiceStacksFeature);
import { boardsMpFeature } from './boards-mp-feature.js?v=d0f821fc'; FEATURES.push(boardsMpFeature);
import { bugReportFeature } from './bug-report-feature.js?v=7137bb84'; FEATURES.push(bugReportFeature);
import { playerVerbsMpFeature } from './player-verbs-mp-feature.js?v=1567098a'; FEATURES.push(playerVerbsMpFeature);
import { snapsFeature } from './snaps-feature.js?v=a8b632c2'; FEATURES.push(snapsFeature);
import { homeStreetMpFeature } from './home-street-mp-feature.js?v=7593e44b'; FEATURES.push(homeStreetMpFeature);
import { homePoolMpFeature } from './home-pool-mp-feature.js?v=fe51d815'; FEATURES.push(homePoolMpFeature);
import { yardVerbsMpFeature } from './yard-verbs-mp-feature.js?v=b95ad066'; FEATURES.push(yardVerbsMpFeature);
import { homeMachinesFeature } from './home-machines-feature.js?v=9e8e715a'; FEATURES.push(homeMachinesFeature);
import { homeStorageFeature } from './home-storage-feature.js?v=dcecfddd'; FEATURES.push(homeStorageFeature);
// Austin 2026-12-19 (Explainer dec-19-quests-for-finished-features call 3): the Magic Rock's Make It Yours quest.
import { makeItYoursFeature } from './make-it-yours-feature.js?v=160b69de'; FEATURES.push(makeItYoursFeature);
// Austin 2026-12-19 (Explainer dec-19-quests-for-finished-features call 1): the Magic Rock's Finding Your Way quest.
import { findingYourWayFeature } from './finding-your-way-feature.js?v=fd443460'; FEATURES.push(findingYourWayFeature);
// Ours (ideas I353, I241): sit, lie down and nap on home furniture.
// Ours (I345): one search over the pack, its bags and everything kept at home.
import { itemFinderFeature } from './item-finder-feature.js?v=6ecd54fc'; FEATURES.push(itemFinderFeature);
import { seatsFeature } from './seats-feature.js?v=95254a64'; FEATURES.push(seatsFeature);
import { codeModeFeature } from './code-mode-feature.js?v=3906aab5'; FEATURES.push(codeModeFeature);
import { snapFrameFeature } from './snap-frame-feature.js?v=2d42c8e2'; FEATURES.push(snapFrameFeature);
import { trophyInfoFeature } from './trophy-info-feature.js?v=07f40ee7'; FEATURES.push(trophyInfoFeature);
import { homeLiveFeature } from './home-live-feature.js?v=a19baa3a'; FEATURES.push(homeLiveFeature);
import { findSellersFeature } from './find-sellers-feature.js?v=9fc7d152'; FEATURES.push(findSellersFeature);
import { questVerbsFeature } from './quest-verbs-feature.js?v=87cdffae'; FEATURES.push(questVerbsFeature);
import { itemVerbsMoreFeature } from './item-verbs-more-feature.js?v=377ea297'; FEATURES.push(itemVerbsMoreFeature);
import { yourLooksFeature } from './your-looks-feature.js?v=4253b5cd'; FEATURES.push(yourLooksFeature);
import { clothingSetsFeature } from './clothing-sets-feature.js?v=e494b2e2'; FEATURES.push(clothingSetsFeature);
import { questPinsFeature } from './quest-pins-feature.js?v=0e07d9a1'; FEATURES.push(questPinsFeature);
// I1357 (ours): Track this: what a project's part or a recipe takes, as a goal in Quests (js/make-goals.js).
import { makeGoalsFeature } from './make-goals-feature.js?v=6030e5fb'; FEATURES.push(makeGoalsFeature);
// Settings that follow the character (Austin 2026-12-19): Settings' switches, Decorate's grid, list sorts.
import { syncedPrefsFeature } from '../synced-prefs.js?v=eb00fe3b'; FEATURES.push(syncedPrefsFeature);
// A community map's own items, badges, recipes and quests in the game's systems: before the features that ask them.
import { mapRealFeature } from './map-real-feature.js?v=529e993e'; FEATURES.push(mapRealFeature);
import { zoneEffectsFeature } from './zone-effects-feature.js?v=347d88e0'; FEATURES.push(zoneEffectsFeature);
import { mapCreaturesFeature } from './map-creatures-feature.js?v=1d43aec5'; FEATURES.push(mapCreaturesFeature);
import { mapGadgetsFeature } from './map-gadgets-feature.js?v=f84aa512'; FEATURES.push(mapGadgetsFeature);
import { updateReadyFeature } from './update-ready-feature.js?v=64bd66d3'; FEATURES.push(updateReadyFeature);
import { butlerImFeature } from './butler-im-feature.js?v=d00ed8c0'; FEATURES.push(butlerImFeature);
import { playerImFeature } from './player-im-feature.js?v=95b5f7f8'; FEATURES.push(playerImFeature);
import { chatReactionsFeature } from './chat-reactions-feature.js?v=009b9d7b'; FEATURES.push(chatReactionsFeature);
import { chatThreadsFeature } from './chat-threads-feature.js?v=5e138f5a'; FEATURES.push(chatThreadsFeature);
import { presenceMpFeature } from './presence-mp-feature.js?v=f7a9e3d1'; FEATURES.push(presenceMpFeature);
import { nameColourFeature } from './name-colour-feature.js?v=705f90e1'; FEATURES.push(nameColourFeature);
import { chatTypingFeature } from './chat-typing-feature.js?v=d3459827'; FEATURES.push(chatTypingFeature);
import { chatExtrasFeature } from './chat-extras-feature.js?v=b5d214bf'; FEATURES.push(chatExtrasFeature);
import { chatSearchFeature } from './chat-search-feature.js?v=72bcd875'; FEATURES.push(chatSearchFeature);
import { communityMpFeature } from './community-mp-feature.js?v=b35829e3'; FEATURES.push(communityMpFeature);
import { questPlateFeature } from './quest-plate-feature.js?v=8082b7d5'; FEATURES.push(questPlateFeature);
import { aggressiveHoeingFeature } from './aggressive-hoeing-feature.js?v=6a26d6ce'; FEATURES.push(aggressiveHoeingFeature);
import { partyScrapingFeature } from './party-scraping-feature.js?v=aef0f2c9'; FEATURES.push(partyScrapingFeature);
import { gardenGnomeFeature } from './garden-gnome-feature.js?v=1a452093'; FEATURES.push(gardenGnomeFeature);
// The staff pet cat (ours, Austin 2026-12-06): an administrator's Heli Kitty on their home street, online only.
import { petCatFeature } from './pet-cat-feature.js?v=ad36d599'; FEATURES.push(petCatFeature);
import { collectionTrophiesFeature } from './collection-trophies-feature.js?v=035b0721'; FEATURES.push(collectionTrophiesFeature);
import { recipeMemoryFeature } from './recipe-memory-feature.js?v=0defd4ac'; FEATURES.push(recipeMemoryFeature);
import { compoundDiscoveryFeature } from './compound-discovery-feature.js?v=bd03e0ba'; FEATURES.push(compoundDiscoveryFeature);
import { sharedGardensFeature } from './shared-gardens-feature.js?v=b76785ab'; FEATURES.push(sharedGardensFeature);
import { sharedPatchesFeature } from './shared-patches-feature.js?v=cc8bface'; FEATURES.push(sharedPatchesFeature);
import { cubimalBattleFeature } from './cubimal-battle-feature.js?v=3913ad07'; FEATURES.push(cubimalBattleFeature);
import { chatPurgeFeature } from './chat-purge-feature.js?v=cb6c250d'; FEATURES.push(chatPurgeFeature);
import { streetFixesFeature } from './street-fixes-feature.js?v=e5913b54'; FEATURES.push(streetFixesFeature);
// Lane apttower (Austin 2026-12-12, ours): a restored apartment tower's street and lobby (its street project is street-jobs').
import { apartmentTowerRestoreFeature } from './apartment-tower-restore-feature.js?v=4da4e355'; FEATURES.push(apartmentTowerRestoreFeature);
// Lane upkeep (js/upkeep.js): the running cleanup's dirt, laid after the tower look above has put the tower in place.
import { upkeepFeature } from './upkeep-feature.js?v=9848ad2f'; FEATURES.push(upkeepFeature);
import { skillBubblesFeature } from './skill-bubbles-feature.js?v=070f1b15'; FEATURES.push(skillBubblesFeature);
// G947 (M3): crews on a home street (help mine, help dig); answers help-mine-feature's queries there.
import { homeCrewMpFeature } from './home-crew-mp-feature.js?v=ee92d877'; FEATURES.push(homeCrewMpFeature);
// TODAYCARD: the start card's Today panel and nudge for a returning player (asks solo-feats for startCardFeat).
import { startTodayFeature } from './start-today-feature.js?v=609703b4'; FEATURES.push(startTodayFeature);
// G1312: a finished Group Hall's street, members only, entered from its lot (street-jobs-feature).
import { groupHallStreetFeature } from './group-hall-street-feature.js?v=892aa1c9'; FEATURES.push(groupHallStreetFeature);
// Austin 2026-12-02: the hall work stays off for players until released (js/group-hall-lot.js HALL_FEATURES).
import { hallGatedFeature } from '../group-hall-lot.js?v=69600f67';
// Lane hallsocial1203: a group hall's room to decorate together, its cabinet, its members' shop, the open house and Go to my hall (ours).
import { groupHallSocialFeature } from './group-hall-social-feature.js?v=a5c2eb9e'; FEATURES.push(hallGatedFeature(groupHallSocialFeature));
// Lane hallbooks1203 (ours): Books bound from notes, and a Group Hall's Bookcase and charter wall.
import { hallBooksFeature } from './hall-books-feature.js?v=de10b90b'; FEATURES.push(hallGatedFeature(hallBooksFeature));
// Lane library408 (ours, I408): a Group Hall's Library: its Annex (or build stage) on the hall street and its reading room's bays.
import { hallLibraryFeature } from './hall-library-feature.js?v=f781917f'; FEATURES.push(hallGatedFeature(hallLibraryFeature));
// Lane hallgoals (ours): a group hall's weekly Giant's Request board and its mystery seed (off unless the goals are on too).
import { hallGoalsFeature } from './hall-goals-feature.js?v=3ff1740a'; FEATURES.push(hallGatedFeature(hallGoalsFeature));
// Austin 2026-12-19 (Explainer dec-19-quests-for-finished-features call 2): the Magic Rock's Group Hall tour.
import { hallTourFeature } from './hall-tour-feature.js?v=50685eda'; FEATURES.push(hallGatedFeature(hallTourFeature));
// Lane hallident (ours): a group's bank and vault, the hall's shared hopper, the crest and the ID card (stage 3, off by default).
import { hallExtrasFeature } from './hall-extras-feature.js?v=07757f2a'; FEATURES.push(hallGatedFeature(hallExtrasFeature));
// I1226 (ours): the hall's sign outside says who the group is and how to join.
import { hallSignAboutFeature } from './hall-sign-about-feature.js?v=12fc5ae9'; FEATURES.push(hallGatedFeature(hallSignAboutFeature));
// I414 (ours): the hall's guestbook on its stand in the Hall Room, and at the hall's front.
import { hallGuestbookFeature } from './hall-guestbook-feature.js?v=461a6d7c'; FEATURES.push(hallGatedFeature(hallGuestbookFeature));
// I948 (ours): the Hall Radio, which everyone in the Hall Room hears together.
import { hallRadioFeature } from './hall-radio-feature.js?v=01253767'; FEATURES.push(hallGatedFeature(hallRadioFeature));
// The same guestbook on the ground floor of a player's Tower (Austin 2026-12-28).
import { towerGuestbookFeature } from './tower-guestbook-feature.js?v=ff11de48'; FEATURES.push(towerGuestbookFeature);
// Lane hallshrine (stage 2A, ours): a group hall's shrine to the Giant its members vote for, group favor and its perks.
import { groupHallShrineFeature } from './group-hall-shrine-feature.js?v=899efe61'; FEATURES.push(hallGatedFeature(groupHallShrineFeature));
// Community maps (phase A): a player's own map plays sealed (its own streets only), no quests, no Rook.
import { communityMapFeature } from './community-map-feature.js?v=f8e85980'; FEATURES.push(communityMapFeature);
// COMMUNITY MAPS: a map's entrance on a street of Ur, and the way out on the map (js/map-gates.js).
import { mapGateFeature } from './map-gate-feature.js?v=cc45c563'; FEATURES.push(mapGateFeature);
// G683: the Moving Box (ready: nothing packs one yet), shown and unpacked in your house.
import { movingBoxFeature } from './moving-box-feature.js?v=3fd7fa92'; FEATURES.push(movingBoxFeature);
// Links to items and places in chat (Create Link for Chat: the pack card, the Map's street menu).
import { chatGameLinksFeature } from './chat-game-links-feature.js?v=e292995a'; FEATURES.push(chatGameLinksFeature);
// Snap cards in chat (ours, Austin 2026-12-13): a click on one opens the Snap over the game (js/snap-links.js).
import { chatSnapsFeature } from './chat-snaps-feature.js?v=bc948165'; FEATURES.push(chatSnapsFeature);
// The Giant's Gut lets you out with a BURP (location.js 289-299).
import { gutBurpFeature } from './gut-burp-feature.js?v=468f0a76'; FEATURES.push(gutBurpFeature);
// The New Day screen's look back at yesterday (inc_daily_history.js): the day's record, kept in the save.
import { dailyHistoryFeature } from './daily-history-feature.js?v=c11a64ea'; FEATURES.push(dailyHistoryFeature);
// Tend-verb bubbles (AIVManager.as): Feed, Pet, Water... over the animal or tree the mouse is on.
import { tendBubblesFeature } from './tend-bubbles-feature.js?v=1d344741'; FEATURES.push(tendBubblesFeature);
// #854: Jump off the balcony of an apartment, onto its tower's street (ours).
import { balconyJumpFeature } from './balcony-jump-feature.js?v=55f12ab6'; FEATURES.push(balconyJumpFeature);
// R64: Glitch's pickup rules for notes on a greeting street, the Cup of Water, the Faded Heart and the Conch.
import { groundRulesFeature } from './ground-rules-feature.js?v=101b5aed'; FEATURES.push(groundRulesFeature);
// #861: "You discover a useful new item!": the first of a class in the pack (items_added 602-629).
import { itemDiscoveryFeature } from './item-discovery-feature.js?v=5b3c335b'; FEATURES.push(itemDiscoveryFeature);
// I378 (#1043): released animals on the Quarter's lot blocks, the same for everyone online (realtime server home_pets.go).
import { quarterPetsMpFeature } from './quarter-pets-mp-feature.js?v=0016cc61'; FEATURES.push(quarterPetsMpFeature);
// #1257: Glitchmas Crackers pulled between players online, settled by the realtime server (cracker.go).
import { crackerMpFeature } from './cracker-mp-feature.js?v=c452cb3e'; FEATURES.push(crackerMpFeature);
// The screen rooks of a Rook attack: rooks scratch and peck the screen, the damage heals (RookManager.as; asks rook-attack for rookScreenState).
import { rookScratchFeature } from './rook-scratch-feature.js?v=24d7a06e'; FEATURES.push(rookScratchFeature);
import { chickenScareFeature } from './chicken-scare-feature.js?v=ff67ca71'; FEATURES.push(chickenScareFeature);
import { gameTeleporterFeature } from './game-teleporter-feature.js?v=d9e6befe'; FEATURES.push(gameTeleporterFeature);
import { levelUpMpFeature } from './level-up-mp-feature.js?v=22659e6d'; FEATURES.push(levelUpMpFeature);
import { badgeNewsMpFeature } from './badge-news-mp-feature.js?v=09250460'; FEATURES.push(badgeNewsMpFeature); // I820
import { restartNoticeFeature } from './restart-notice-feature.js?v=2b4c2d8a'; FEATURES.push(restartNoticeFeature); // I823
// G982 Pot Luck Day, part A: the chicken costumes (after seasons-feature, whose seasonOn it asks).
import { potLuckFeature } from './pot-luck-feature.js?v=c5b3fe04'; FEATURES.push(potLuckFeature);
import { potLuckFeastFeature } from './pot-luck-feast-feature.js?v=3f9755bb'; FEATURES.push(potLuckFeastFeature);
// G1009 Thanksgiving Day's feast: eat-in-place piles of the week's table food (asks pot-luck-feast for its counts).
import { feastDayFeature } from './feast-day-feature.js?v=f454dbec'; FEATURES.push(feastDayFeature);
// G1375 Light the Glitchmas Tree: the town tree project on Groddle Forest Junction (runs through street-jobs' projectApi).
import { glitchmasTreeFeature } from './glitchmas-tree-feature.js?v=f4b23029'; FEATURES.push(glitchmasTreeFeature);
// G1375 slice 2: the Glitchmas Tree keepsake in a home (Light up / Lights out, its lights over the night).
import { glitchmasKeepsakeFeature } from './glitchmas-keepsake-feature.js?v=8344c7c1'; FEATURES.push(glitchmasKeepsakeFeature);
// #1173 (ours): Light the fire / Put out the fire on a Fireplace in your own home (js/home-fireplace.js).
import { fireplaceFeature } from './fireplace-feature.js?v=966462a1'; FEATURES.push(fireplaceFeature);
import { calendarFeature } from './calendar-feature.js?v=1bf3bf61'; FEATURES.push(calendarFeature);
// G1195 Happy New Ur: the countdown at the Groddle midnights of December 31, the show and the party street.
import { newUrFeature } from './new-ur-feature.js?v=5b2e2d89'; FEATURES.push(newUrFeature);
import { newUrPartyFeature } from './new-ur-party-feature.js?v=09dd38eb'; FEATURES.push(newUrPartyFeature);
import { newUrTableFeature } from './new-ur-table-feature.js?v=0df3cd8b'; FEATURES.push(newUrTableFeature);
// Meteor showers and lone shooting stars in the night sky (ours): started from the console, synced by the server.
import { meteorShowerFeature } from './meteor-shower-feature.js?v=5a979b04'; FEATURES.push(meteorShowerFeature);
import { rooftopFeature } from './rooftop-feature.js?v=a00eaa67'; FEATURES.push(rooftopFeature);
// SKY ORB (ours, Austin 2026-12-12): a sun and moon crossing the sky with the clock, for everyone (Settings turns it off).
import { skyOrbFeature } from './sky-orb-feature.js?v=5dcb75a1'; FEATURES.push(skyOrbFeature);
// #949: the Extremely Rare Items Vendor on Haqiq Cedony at night (ours): solo by the clock, online the server's word.
import { rareVendorFeature } from './rare-vendor-feature.js?v=699c9bcf'; FEATURES.push(rareVendorFeature);
// I829: online, everybody on the street sees the Rube, Juju Bandit, mail Frog or Smuggler who came to somebody else.
import { streetVisitorsFeature } from './street-visitors-feature.js?v=5e63f566'; FEATURES.push(streetVisitorsFeature);
// Austin 2026-12-09: the rare vendor's counted rows (99 Imitation Grichmas Yetis): solo per save, online the world's.
import { rareStockFeature } from './rare-stock-feature.js?v=34c45d29'; FEATURES.push(rareStockFeature);
// Lane climblab (ours): the climb lab's wall, rope and panel, only on the lab street (?climblab=).
import { climbLabFeature } from './climb-lab-feature.js?v=23b28ea1'; FEATURES.push(climbLabFeature);
// I699 (ours): the Big Toolbox and its quest, Every Tool in the Box (js/big-toolbox.js).
import { bigToolboxFeature } from './big-toolbox-feature.js?v=c623b743'; FEATURES.push(bigToolboxFeature);
// A Day's Work: Tiny Speck's unfinished quest of four things in one game day (js/days-work-quest.js).
import { daysWorkFeature } from './days-work-feature.js?v=1efe417e'; FEATURES.push(daysWorkFeature);
// I787: how many others online have the same crowd quest, and a button that asks in Global Chat (js/crowd-quests.js).
import { crowdQuestsFeature } from './crowd-quests-feature.js?v=95c6f489'; FEATURES.push(crowdQuestsFeature);
// I465, I574 (ours): break a compound down, and cook with what is in the Refrigerator (js/making.js).
import { makingBreakdownFeature } from './making-breakdown-feature.js?v=7ae9705b'; FEATURES.push(makingBreakdownFeature);
import { makingLarderFeature } from './making-larder-feature.js?v=d8105bb9'; FEATURES.push(makingLarderFeature);
// I893: your own private names for your homes (js/home-names.js).
import { homeNamesFeature } from './home-names-feature.js?v=f3d83a79'; FEATURES.push(homeNamesFeature);
// I847: how many animals live on your home street, and how many fit (js/home-animals.js).
import { homeAnimalsFeature } from './home-animals-feature.js?v=ba288e65'; FEATURES.push(homeAnimalsFeature);
// I779 (ours): what was just sold to a vendor can be bought back (js/vendor-buyback.js).
import { vendorBuybackFeature } from '../vendor-buyback.js?v=e55e31e8'; FEATURES.push(vendorBuybackFeature);
// I870: up to ten favorite streets with a heart on the Map (js/map-hearts.js); after map-routes, whose stops and pin they keep off.
import { mapHeartsFeature } from './map-hearts-feature.js?v=700c28bb'; FEATURES.push(mapHeartsFeature);
import { smallPotionFeature } from './small-potion-feature.js?v=3ad70e19'; FEATURES.push(smallPotionFeature);
import { streetObjectsFeature } from './street-objects-feature.js?v=5fa0b7fb'; FEATURES.push(streetObjectsFeature);
import { realtimeFeature } from './realtime-feature.js?v=6e0ba9ec'; FEATURES.push(realtimeFeature);
import { accountBackupFeature } from './account-backup-feature.js?v=05815eb6'; FEATURES.push(accountBackupFeature);

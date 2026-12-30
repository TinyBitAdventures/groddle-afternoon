/**
 * Feature registry (see js/feature-host.js). Add a feature by importing it
 * here and appending it to FEATURES; game.js never needs to change.
 * Order matters only for first-answer hooks (enterGate, query, ecologyOverride).
 */

import { questFlagsFeature } from './quest-flags-feature.js?v=17c6ef48';
import { hellFeature } from './hell-feature.js?v=b887b7ad';
import { resourceNodesFeature } from './resource-nodes-feature.js?v=524e5932';
import { questOffersFeature } from './quest-offers-feature.js?v=32839756';
import { meditationFeature } from './meditation-feature.js?v=8c09ffd5';
import { teleportationFeature } from './teleportation-feature.js?v=8cd249de';
import { racesFeature } from './races-feature.js?v=d178c68c';
import { mayhemFeature } from './mayhem-feature.js?v=0541ea69';
import { crownsFeature } from './crowns-feature.js?v=4acef436';
import { patchesFeature } from './patches-feature.js?v=0a772769';
import { foxesFeature } from './foxes-feature.js?v=43d067e4';
import { heliKittiesFeature } from './heli-kitties-feature.js?v=d8158dd3';
import { homesFeature } from './homes-feature.js?v=4a7b375e';
import { rookAttackFeature } from './rook-attack-feature.js?v=4b4c31e8';
import { streetFurnitureFeature } from './street-furniture-feature.js?v=4aa2dfa1';
import { doorsFeature } from './doors-feature.js?v=f8d11142';
import { locationEventsFeature } from './location-events-feature.js?v=18d45e4d';
import { puzzlesFeature } from './puzzles-feature.js?v=7afda8be';
import { puzzleScenesFeature } from './puzzle-scenes-feature.js?v=534bcb08';
import { streetJobsFeature } from './street-jobs-feature.js?v=fcd3776c';
import { imaginationFeature } from './imagination-feature.js?v=065f9be4';
import { supplyFeature } from './supply-feature.js?v=7d02114d';
import { giantIconsFeature } from './giant-icons-feature.js?v=7ae23c30';
import { rubeFeature } from './rube-feature.js?v=5c0802ab';
import { unlearningFeature } from './unlearning-feature.js?v=e7791d88';
import { dropsFeature } from './drops-feature.js?v=308722e0';
import { masterGardenFeature } from './master-garden-feature.js?v=af73a1ef';
import { animalHusbandryFeature } from './animal-husbandry-feature.js?v=32ee5f55';
import { questInstancesFeature } from './quest-instances-feature.js?v=0dbe0ae8';
import { partySpacesFeature } from './party-spaces-feature.js?v=62e8dd31';
import { seasonsFeature } from './seasons-feature.js?v=3882efb4';
import { cameraModeFeature } from './camera-mode-feature.js?v=49e58164';
import { newxpFeature } from './newxp-feature.js?v=43780d4c';
import { streetMinimapFeature } from './street-minimap-feature.js?v=8aa6b947';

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
import { smugglingFeature } from './smuggling-feature.js?v=dc75e780'; FEATURES.push(smugglingFeature);
import { homeTowerFeature } from './home-tower-feature.js?v=dc10c18f'; FEATURES.push(homeTowerFeature);
import { secretSpotsFeature } from './secret-spots-feature.js?v=bcb4a98c'; FEATURES.push(secretSpotsFeature);
import { musicblocksFeature } from './musicblocks-feature.js?v=1d3398f3'; FEATURES.push(musicblocksFeature);
import { shrineHintFeature } from './shrine-hint-feature.js?v=a1eed008'; FEATURES.push(shrineHintFeature);
import { towerRoomsFeature } from './tower-rooms-feature.js?v=deb11c4d'; FEATURES.push(towerRoomsFeature);
import { midTowerFeature } from './mid-tower-feature.js?v=117864b3'; FEATURES.push(midTowerFeature);
import { treeDeathFeature } from './tree-death-feature.js?v=7732fea0'; FEATURES.push(treeDeathFeature);
import { enchantedForestFeature } from './enchanted-forest-feature.js?v=adb03143'; FEATURES.push(enchantedForestFeature);
import { jujuBanditsFeature } from './juju-bandits-feature.js?v=575157ee'; FEATURES.push(jujuBanditsFeature);
import { craftybotFeature } from './craftybot-feature.js?v=3e20a4a4'; FEATURES.push(craftybotFeature);
import { moodDecayFeature } from './mood-decay-feature.js?v=64e4d94e'; FEATURES.push(moodDecayFeature);
import { animalMoodFeature } from './animal-mood-feature.js?v=d0f62db5'; FEATURES.push(animalMoodFeature);
import { butlerFeature } from './butler-feature.js?v=27b84811'; FEATURES.push(butlerFeature);
import { mailCourierFeature } from './mail-courier-feature.js?v=8e157ff5'; FEATURES.push(mailCourierFeature);
import { pouchFeature } from './elemental-pouch-feature.js?v=a23f05cf'; FEATURES.push(pouchFeature);
import { bagsFeature } from './bags-feature.js?v=4090fada'; FEATURES.push(bagsFeature);
import { hiSignsFeature } from './hi-signs-feature.js?v=2f2cc597'; FEATURES.push(hiSignsFeature);
import { gwendolynRoom23Feature } from './gwendolyn-room-23-feature.js?v=d2609291'; FEATURES.push(gwendolynRoom23Feature);
import { cubimalRaceFeature } from './cubimal-race-feature.js?v=e0045d7b'; FEATURES.push(cubimalRaceFeature);
import { symphoniousMaximusFeature } from './symphonious-maximus-feature.js?v=515c02ad'; FEATURES.push(symphoniousMaximusFeature);
import { hiddenFloorsFeature } from './hidden-floors-feature.js?v=8f83dd6c'; FEATURES.push(hiddenFloorsFeature);
// Glitch's Random Hole (items/random_hole.js): touch one and pop out of another on the same street.
import { randomHolesFeature } from './random-holes-feature.js?v=6da62c74'; FEATURES.push(randomHolesFeature);
import { physicsChangersFeature } from './physics-changers-feature.js?v=1a116c08'; FEATURES.push(physicsChangersFeature);
import { vicarsPeakFeature } from './vicars-peak-feature.js?v=cae0db29'; FEATURES.push(vicarsPeakFeature);
import { thornfadLettersFeature } from './thornfad-letters-feature.js?v=74c56c02'; FEATURES.push(thornfadLettersFeature);
import { streetToysFeature } from './street-toys-feature.js?v=ef2de171'; FEATURES.push(streetToysFeature);
import { koulatoJarsFeature } from './koulato-jars-feature.js?v=6fcf28da'; FEATURES.push(koulatoJarsFeature);
// #927: a street script's trade with the player (Unnu Slight's dragon eats 80 Broccoli for a Ruby).
import { streetRewardsFeature } from './street-rewards-feature.js?v=39a2fd9f'; FEATURES.push(streetRewardsFeature);
import { rebuiltRoomsFeature } from './rebuilt-rooms-feature.js?v=128b79fc'; FEATURES.push(rebuiltRoomsFeature);
// I441: the model homes, rebuilt show houses anybody may walk through (js/model-home.js).
import { modelHomeFeature } from './model-home-feature.js?v=ed2825b2'; FEATURES.push(modelHomeFeature);
import { quarterFeature } from './quarter-feature.js?v=9ba2f59f'; FEATURES.push(quarterFeature);
// #1536: Housing Style Showroom sandbox (inert outside ?showroom= practice copy; before treehouse-feature for treehouseHeld).
import { housingShowroomFeature } from './housing-showroom-feature.js?v=1d17866e'; FEATURES.push(housingShowroomFeature);
import { treehouseFeature } from './treehouse-feature.js?v=09aaa48b'; FEATURES.push(treehouseFeature);
// Lane treehome1206: the Groddle Gazette, today's copy on one street, needed to buy a treehouse.
import { gazetteFeature } from './gazette-feature.js?v=348e7b44'; FEATURES.push(gazetteFeature);
import { deadEndsFeature } from './dead-ends-feature.js?v=aecb9d7b'; FEATURES.push(deadEndsFeature);
import { interrogationRoomFeature } from './interrogation-room-feature.js?v=cc982484'; FEATURES.push(interrogationRoomFeature);
import { birthdayPartyFeature } from './birthday-party-feature.js?v=7f9ed00d'; FEATURES.push(birthdayPartyFeature);
// The Key Ring (I740, ours, a Testers' Lab opt-in): keys, papers and tickets in one window, off the pack.
// I774 (ours, Austin 2026-12-24): where currants went and came from; kept for everyone, its window a Lab opt-in.
// I838 (ours): one piece of clothing made for a tester (js/made-for-you.js).
import { madeForYouFeature } from './made-for-you-feature.js?v=1b20c615'; FEATURES.push(madeForYouFeature);
import { currantsLedgerFeature } from './currants-ledger-feature.js?v=021d08d6'; FEATURES.push(currantsLedgerFeature);
import { keyRingFeature } from './key-ring-feature.js?v=bcfed95c'; FEATURES.push(keyRingFeature);
// I780 (ours, Austin 2026-12-24): what the magic rock holds for a full pack slows you; a Lab opt-in.
import { encumberedFeature } from './encumbered-feature.js?v=b2ff6ac2'; FEATURES.push(encumberedFeature);
import { placesSignpostFeature } from './places-signpost-feature.js?v=00000000'; FEATURES.push(placesSignpostFeature);
// I1328 (ours, Austin 2026-12-30): two players swap homes; a Lab opt-in.
import { homeSwapFeature } from './home-swap-feature.js?v=00000000'; FEATURES.push(homeSwapFeature);
import { testerLabFeature } from './tester-lab-feature.js?v=dd6abec7'; FEATURES.push(testerLabFeature);
import { hostEventFeature } from './host-event-feature.js?v=d9fc9a46'; FEATURES.push(hostEventFeature);
import { finderFeature } from './finder-feature.js?v=0cc376e2'; FEATURES.push(finderFeature);
import { towerFloorsFeature } from './tower-floors-feature.js?v=d55d6ff7'; FEATURES.push(towerFloorsFeature);
import { subwayFeature } from './subway-feature.js?v=1d4bdbba'; FEATURES.push(subwayFeature);
import { vendorNpcsFeature } from './vendor-npcs-feature.js?v=212c3fe9'; FEATURES.push(vendorNpcsFeature);
import { powdersFeature } from './powders-feature.js?v=d54b7448'; FEATURES.push(powdersFeature);
import { itemVerbsFeature } from './item-verbs-feature.js?v=d4b3c8b5'; FEATURES.push(itemVerbsFeature);
import { artifactsFeature } from './artifacts-feature.js?v=fc812a2c'; FEATURES.push(artifactsFeature);
import { doorDrinkFeature } from './door-drink-feature.js?v=f564fa60'; FEATURES.push(doorDrinkFeature);
import { buffTriggersFeature } from './buff-triggers-feature.js?v=8a86f992'; FEATURES.push(buffTriggersFeature);
import { snoConesFeature } from './sno-cones-feature.js?v=0bf6678f'; FEATURES.push(snoConesFeature);
import { bureaucraticHallsFeature } from './bureaucratic-halls-feature.js?v=78667d8d'; FEATURES.push(bureaucraticHallsFeature);
import { potionsFeature } from './potions-feature.js?v=81277ae2'; FEATURES.push(potionsFeature);
import { purpleJourneyFeature } from './purple-journey-feature.js?v=572da05b'; FEATURES.push(purpleJourneyFeature);
import { smallItemsFeature } from './small-items-feature.js?v=37f761a5'; FEATURES.push(smallItemsFeature);
import { crabsFeature } from './crabs-feature.js?v=9515c603'; FEATURES.push(crabsFeature);
// G1245 (#661, ours): the Vine Radio on a home street, its Choose music sheet and its music.
import { radioFeature } from './vine-radio-feature.js?v=b14914be'; FEATURES.push(radioFeature);
import { fireDragonFeature } from './fire-dragon-feature.js?v=dc72cabb'; FEATURES.push(fireDragonFeature);
import { hellBarFeature } from './hell-bar-feature.js?v=6d52c08d'; FEATURES.push(hellBarFeature);
import { machineRoomsFeature } from './machine-rooms-feature.js?v=000072e7'; FEATURES.push(machineRoomsFeature);
import { gardenGuanoFeature } from './garden-guano-feature.js?v=9d7ed23f'; FEATURES.push(gardenGuanoFeature);
import { worldDropFeature } from './world-drop-feature.js?v=1692809e'; FEATURES.push(worldDropFeature);
import { gardenNoticesFeature } from './garden-notices-feature.js?v=ea3ee3d6'; FEATURES.push(gardenNoticesFeature);
import { soloFeatsFeature } from './solo-feats-feature.js?v=14613893'; FEATURES.push(soloFeatsFeature);
import { slashCommandsFeature } from './slash-commands-feature.js?v=1908403c'; FEATURES.push(slashCommandsFeature);
import { hellTicketsFeature } from './hell-tickets-feature.js?v=71690a11'; FEATURES.push(hellTicketsFeature);
// Drinks on Naraka's high ledges (ours from footage, #965): a Spicy Grog in Panka Surazu, an Earthshaker in Mada Tamaha.
import { narakaDrinksFeature } from './naraka-drinks-feature.js?v=2cd2472b'; FEATURES.push(narakaDrinksFeature);
import { packTreeVerbsFeature } from './pack-tree-verbs-feature.js?v=0c57cd84'; FEATURES.push(packTreeVerbsFeature);
import { packToolVerbsFeature } from './pack-tool-verbs-feature.js?v=30c74635'; FEATURES.push(packToolVerbsFeature);
import { streetSpiritsFeature } from './street-spirits-feature.js?v=d3ed1176'; FEATURES.push(streetSpiritsFeature);
import { mapRoutesFeature } from './map-routes-feature.js?v=6bf2e2d0'; FEATURES.push(mapRoutesFeature);
import { swfFeature } from './swf-feature.js?v=0a5e04bc'; FEATURES.push(swfFeature);
import { machineArtFeature } from './machine-art-feature.js?v=afc30255'; FEATURES.push(machineArtFeature);
import { conversationsFeature } from './conversations-feature.js?v=f6913d34'; FEATURES.push(conversationsFeature);
import { quoinShardsFeature } from './quoin-shards-feature.js?v=50ec155f'; FEATURES.push(quoinShardsFeature);
import { helpMineFeature } from './help-mine-feature.js?v=0ccebd4b'; FEATURES.push(helpMineFeature);
import { familiarDialogFeature } from './familiar-dialog-feature.js?v=12472ae5'; FEATURES.push(familiarDialogFeature);
import { spiritLonelinessFeature } from './spirit-loneliness-feature.js?v=b695b792'; FEATURES.push(spiritLonelinessFeature);
import { funpickleFeature } from './funpickle-feature.js?v=87c4b023'; FEATURES.push(funpickleFeature);
import { qurazyFeature } from './qurazy-feature.js?v=75bb1121'; FEATURES.push(qurazyFeature);
import { energyDecayFeature } from './energy-decay-feature.js?v=948ebe7b'; FEATURES.push(energyDecayFeature);
import { partyFeature } from './party-feature.js?v=fdb06954'; FEATURES.push(partyFeature);
import { sharedQuoinsFeature } from './shared-quoins-feature.js?v=d4d871f1'; FEATURES.push(sharedQuoinsFeature);
// #1710 (ours, idea I722): the Quoin Focus upgrade card: ignored kinds of quoin turn grey and stay on the street.
import { quoinFocusFeature } from './quoin-focus-feature.js?v=942d93c7'; FEATURES.push(quoinFocusFeature);
import { tradeFeature } from './trade-feature.js?v=622908ee'; FEATURES.push(tradeFeature);
import { ledgerFeature } from './ledger-feature.js?v=3cb69cfa'; FEATURES.push(ledgerFeature);
import { vendorFinderFeature } from './vendor-finder-feature.js?v=892fbe1e'; FEATURES.push(vendorFinderFeature);
import { buddiesFeature } from './buddies-feature.js?v=0b5098d4'; FEATURES.push(buddiesFeature);
import { profilesFeature } from './profiles-feature.js?v=a476ee4d'; FEATURES.push(profilesFeature);
import { neighboursMpFeature } from './neighbours-mp-feature.js?v=72476f6b'; FEATURES.push(neighboursMpFeature);
import { questsMpFeature } from './quests-mp-feature.js?v=9fffd3cd'; FEATURES.push(questsMpFeature);
import { peatQuestMpFeature } from './peat-quest-mp-feature.js?v=18127657'; FEATURES.push(peatQuestMpFeature);
import { groupsFeature } from './groups-feature.js?v=6370c478'; FEATURES.push(groupsFeature);
import { giftsFeature } from './gifts-feature.js?v=796b7f7b'; FEATURES.push(giftsFeature);
import { auctionsFeature } from './auctions-feature.js?v=a1055392'; FEATURES.push(auctionsFeature);
import { playerMailFeature } from './player-mail-feature.js?v=08fd6882'; FEATURES.push(playerMailFeature);
import { followMpFeature } from './follow-mp-feature.js?v=c8345271'; FEATURES.push(followMpFeature);
import { summonMpFeature } from './summon-mp-feature.js?v=fa0eb0a2'; FEATURES.push(summonMpFeature);
import { greetersFeature } from './greeters-feature.js?v=dfe4f183'; FEATURES.push(greetersFeature);
import { hogHaulMpFeature } from './hog-haul-mp-feature.js?v=c9c7181b'; FEATURES.push(hogHaulMpFeature);
import { dropsMpFeature } from './drops-mp-feature.js?v=8928da4a'; FEATURES.push(dropsMpFeature);
import { gravesMpFeature } from './graves-mp-feature.js?v=a7852b0a'; FEATURES.push(gravesMpFeature);
import { doorKeysFeature } from './door-keys-feature.js?v=2569053b'; FEATURES.push(doorKeysFeature);
import { spiceStacksFeature } from './spice-stacks-feature.js?v=b8c7544d'; FEATURES.push(spiceStacksFeature);
import { boardsMpFeature } from './boards-mp-feature.js?v=fa99f29c'; FEATURES.push(boardsMpFeature);
import { bugReportFeature } from './bug-report-feature.js?v=c309cff6'; FEATURES.push(bugReportFeature);
import { playerVerbsMpFeature } from './player-verbs-mp-feature.js?v=99dbab79'; FEATURES.push(playerVerbsMpFeature);
import { snapsFeature } from './snaps-feature.js?v=4be03937'; FEATURES.push(snapsFeature);
import { homeStreetMpFeature } from './home-street-mp-feature.js?v=8c675ff2'; FEATURES.push(homeStreetMpFeature);
import { homePoolMpFeature } from './home-pool-mp-feature.js?v=fe51d815'; FEATURES.push(homePoolMpFeature);
import { yardVerbsMpFeature } from './yard-verbs-mp-feature.js?v=609d64d1'; FEATURES.push(yardVerbsMpFeature);
import { homeMachinesFeature } from './home-machines-feature.js?v=4ba59fba'; FEATURES.push(homeMachinesFeature);
import { homeStorageFeature } from './home-storage-feature.js?v=61975527'; FEATURES.push(homeStorageFeature);
// Austin 2026-12-19 (Explainer dec-19-quests-for-finished-features call 3): the Magic Rock's Make It Yours quest.
import { makeItYoursFeature } from './make-it-yours-feature.js?v=93b60349'; FEATURES.push(makeItYoursFeature);
// Austin 2026-12-19 (Explainer dec-19-quests-for-finished-features call 1): the Magic Rock's Finding Your Way quest.
import { findingYourWayFeature } from './finding-your-way-feature.js?v=cdea7546'; FEATURES.push(findingYourWayFeature);
// Ours (ideas I353, I241): sit, lie down and nap on home furniture.
// Ours (I345): one search over the pack, its bags and everything kept at home.
import { itemFinderFeature } from './item-finder-feature.js?v=f40c185c'; FEATURES.push(itemFinderFeature);
import { seatsFeature } from './seats-feature.js?v=9287b935'; FEATURES.push(seatsFeature);
import { codeModeFeature } from './code-mode-feature.js?v=4a3bfa43'; FEATURES.push(codeModeFeature);
import { snapFrameFeature } from './snap-frame-feature.js?v=e33b6f43'; FEATURES.push(snapFrameFeature);
import { trophyInfoFeature } from './trophy-info-feature.js?v=70b0fe33'; FEATURES.push(trophyInfoFeature);
import { homeLiveFeature } from './home-live-feature.js?v=cb4c9ebd'; FEATURES.push(homeLiveFeature);
import { findSellersFeature } from './find-sellers-feature.js?v=142e8cfd'; FEATURES.push(findSellersFeature);
import { questVerbsFeature } from './quest-verbs-feature.js?v=b2e50c7e'; FEATURES.push(questVerbsFeature);
import { itemVerbsMoreFeature } from './item-verbs-more-feature.js?v=c7817112'; FEATURES.push(itemVerbsMoreFeature);
import { yourLooksFeature } from './your-looks-feature.js?v=476b6590'; FEATURES.push(yourLooksFeature);
import { clothingSetsFeature } from './clothing-sets-feature.js?v=0828ece4'; FEATURES.push(clothingSetsFeature);
import { questPinsFeature } from './quest-pins-feature.js?v=0e07d9a1'; FEATURES.push(questPinsFeature);
// Settings that follow the character (Austin 2026-12-19): Settings' switches, Decorate's grid, list sorts.
import { syncedPrefsFeature } from '../synced-prefs.js?v=8a80caab'; FEATURES.push(syncedPrefsFeature);
// A community map's own items, badges, recipes and quests in the game's systems: before the features that ask them.
import { mapRealFeature } from './map-real-feature.js?v=b508f095'; FEATURES.push(mapRealFeature);
import { zoneEffectsFeature } from './zone-effects-feature.js?v=918b919e'; FEATURES.push(zoneEffectsFeature);
import { mapCreaturesFeature } from './map-creatures-feature.js?v=ce2019ab'; FEATURES.push(mapCreaturesFeature);
import { mapGadgetsFeature } from './map-gadgets-feature.js?v=73619043'; FEATURES.push(mapGadgetsFeature);
import { updateReadyFeature } from './update-ready-feature.js?v=64bd66d3'; FEATURES.push(updateReadyFeature);
import { butlerImFeature } from './butler-im-feature.js?v=f7f127da'; FEATURES.push(butlerImFeature);
import { playerImFeature } from './player-im-feature.js?v=678efa4e'; FEATURES.push(playerImFeature);
import { chatReactionsFeature } from './chat-reactions-feature.js?v=e80233f8'; FEATURES.push(chatReactionsFeature);
import { chatThreadsFeature } from './chat-threads-feature.js?v=ec9bf553'; FEATURES.push(chatThreadsFeature);
import { presenceMpFeature } from './presence-mp-feature.js?v=346bf541'; FEATURES.push(presenceMpFeature);
import { nameColourFeature } from './name-colour-feature.js?v=00000000'; FEATURES.push(nameColourFeature);
import { chatTypingFeature } from './chat-typing-feature.js?v=00000000'; FEATURES.push(chatTypingFeature);
import { chatExtrasFeature } from './chat-extras-feature.js?v=00000000'; FEATURES.push(chatExtrasFeature);
import { chatSearchFeature } from './chat-search-feature.js?v=00000000'; FEATURES.push(chatSearchFeature);
import { communityMpFeature } from './community-mp-feature.js?v=af239511'; FEATURES.push(communityMpFeature);
import { questPlateFeature } from './quest-plate-feature.js?v=8082b7d5'; FEATURES.push(questPlateFeature);
import { aggressiveHoeingFeature } from './aggressive-hoeing-feature.js?v=6e60d7dd'; FEATURES.push(aggressiveHoeingFeature);
import { partyScrapingFeature } from './party-scraping-feature.js?v=e4d61c98'; FEATURES.push(partyScrapingFeature);
import { gardenGnomeFeature } from './garden-gnome-feature.js?v=b690b3be'; FEATURES.push(gardenGnomeFeature);
// The staff pet cat (ours, Austin 2026-12-06): an administrator's Heli Kitty on their home street, online only.
import { petCatFeature } from './pet-cat-feature.js?v=638115b9'; FEATURES.push(petCatFeature);
import { collectionTrophiesFeature } from './collection-trophies-feature.js?v=0375f5a6'; FEATURES.push(collectionTrophiesFeature);
import { recipeMemoryFeature } from './recipe-memory-feature.js?v=451d9552'; FEATURES.push(recipeMemoryFeature);
import { compoundDiscoveryFeature } from './compound-discovery-feature.js?v=e49642fa'; FEATURES.push(compoundDiscoveryFeature);
import { sharedGardensFeature } from './shared-gardens-feature.js?v=9b1160bc'; FEATURES.push(sharedGardensFeature);
import { sharedPatchesFeature } from './shared-patches-feature.js?v=a5a3899e'; FEATURES.push(sharedPatchesFeature);
import { cubimalBattleFeature } from './cubimal-battle-feature.js?v=2ae0c4a1'; FEATURES.push(cubimalBattleFeature);
import { chatPurgeFeature } from './chat-purge-feature.js?v=cb6c250d'; FEATURES.push(chatPurgeFeature);
import { streetFixesFeature } from './street-fixes-feature.js?v=f0acce22'; FEATURES.push(streetFixesFeature);
// Lane apttower (Austin 2026-12-12, ours): a restored apartment tower's street and lobby (its street project is street-jobs').
import { apartmentTowerRestoreFeature } from './apartment-tower-restore-feature.js?v=45b48730'; FEATURES.push(apartmentTowerRestoreFeature);
// Lane upkeep (js/upkeep.js): the running cleanup's dirt, laid after the tower look above has put the tower in place.
import { upkeepFeature } from './upkeep-feature.js?v=24d6f791'; FEATURES.push(upkeepFeature);
import { skillBubblesFeature } from './skill-bubbles-feature.js?v=8ad493e9'; FEATURES.push(skillBubblesFeature);
// G947 (M3): crews on a home street (help mine, help dig); answers help-mine-feature's queries there.
import { homeCrewMpFeature } from './home-crew-mp-feature.js?v=be288824'; FEATURES.push(homeCrewMpFeature);
// TODAYCARD: the start card's Today panel and nudge for a returning player (asks solo-feats for startCardFeat).
import { startTodayFeature } from './start-today-feature.js?v=b93b2783'; FEATURES.push(startTodayFeature);
// G1312: a finished Group Hall's street, members only, entered from its lot (street-jobs-feature).
import { groupHallStreetFeature } from './group-hall-street-feature.js?v=51e5e41f'; FEATURES.push(groupHallStreetFeature);
// Austin 2026-12-02: the hall work stays off for players until released (js/group-hall-lot.js HALL_FEATURES).
import { hallGatedFeature } from '../group-hall-lot.js?v=69600f67';
// Lane hallsocial1203: a group hall's room to decorate together, its cabinet, its members' shop, the open house and Go to my hall (ours).
import { groupHallSocialFeature } from './group-hall-social-feature.js?v=923b5063'; FEATURES.push(hallGatedFeature(groupHallSocialFeature));
// Lane hallbooks1203 (ours): Books bound from notes, and a Group Hall's Bookcase and charter wall.
import { hallBooksFeature } from './hall-books-feature.js?v=5d1ebb67'; FEATURES.push(hallGatedFeature(hallBooksFeature));
// Lane library408 (ours, I408): a Group Hall's Library: its Annex (or build stage) on the hall street and its reading room's bays.
import { hallLibraryFeature } from './hall-library-feature.js?v=c6fe15e1'; FEATURES.push(hallGatedFeature(hallLibraryFeature));
// Lane hallgoals (ours): a group hall's weekly Giant's Request board and its mystery seed (off unless the goals are on too).
import { hallGoalsFeature } from './hall-goals-feature.js?v=5de725fc'; FEATURES.push(hallGatedFeature(hallGoalsFeature));
// Austin 2026-12-19 (Explainer dec-19-quests-for-finished-features call 2): the Magic Rock's Group Hall tour.
import { hallTourFeature } from './hall-tour-feature.js?v=a19165bc'; FEATURES.push(hallGatedFeature(hallTourFeature));
// Lane hallident (ours): a group's bank and vault, the hall's shared hopper, the crest and the ID card (stage 3, off by default).
import { hallExtrasFeature } from './hall-extras-feature.js?v=674a1e68'; FEATURES.push(hallGatedFeature(hallExtrasFeature));
// I1226 (ours): the hall's sign outside says who the group is and how to join.
import { hallSignAboutFeature } from './hall-sign-about-feature.js?v=a226dc4e'; FEATURES.push(hallGatedFeature(hallSignAboutFeature));
// I414 (ours): the hall's guestbook on its stand in the Hall Room, and at the hall's front.
import { hallGuestbookFeature } from './hall-guestbook-feature.js?v=47c53157'; FEATURES.push(hallGatedFeature(hallGuestbookFeature));
// I948 (ours): the Hall Radio, which everyone in the Hall Room hears together.
import { hallRadioFeature } from './hall-radio-feature.js?v=75f2852e'; FEATURES.push(hallGatedFeature(hallRadioFeature));
// The same guestbook on the ground floor of a player's Tower (Austin 2026-12-28).
import { towerGuestbookFeature } from './tower-guestbook-feature.js?v=a7e67650'; FEATURES.push(towerGuestbookFeature);
// Lane hallshrine (stage 2A, ours): a group hall's shrine to the Giant its members vote for, group favor and its perks.
import { groupHallShrineFeature } from './group-hall-shrine-feature.js?v=2be47557'; FEATURES.push(hallGatedFeature(groupHallShrineFeature));
// Community maps (phase A): a player's own map plays sealed (its own streets only), no quests, no Rook.
import { communityMapFeature } from './community-map-feature.js?v=db4206a8'; FEATURES.push(communityMapFeature);
// COMMUNITY MAPS: a map's entrance on a street of Ur, and the way out on the map (js/map-gates.js).
import { mapGateFeature } from './map-gate-feature.js?v=44301b30'; FEATURES.push(mapGateFeature);
// G683: the Moving Box (ready: nothing packs one yet), shown and unpacked in your house.
import { movingBoxFeature } from './moving-box-feature.js?v=85751e7e'; FEATURES.push(movingBoxFeature);
// Links to items and places in chat (Create Link for Chat: the pack card, the Map's street menu).
import { chatGameLinksFeature } from './chat-game-links-feature.js?v=ff3fd86c'; FEATURES.push(chatGameLinksFeature);
// Snap cards in chat (ours, Austin 2026-12-13): a click on one opens the Snap over the game (js/snap-links.js).
import { chatSnapsFeature } from './chat-snaps-feature.js?v=bc948165'; FEATURES.push(chatSnapsFeature);
// The Giant's Gut lets you out with a BURP (location.js 289-299).
import { gutBurpFeature } from './gut-burp-feature.js?v=468f0a76'; FEATURES.push(gutBurpFeature);
// The New Day screen's look back at yesterday (inc_daily_history.js): the day's record, kept in the save.
import { dailyHistoryFeature } from './daily-history-feature.js?v=3846a00d'; FEATURES.push(dailyHistoryFeature);
// Tend-verb bubbles (AIVManager.as): Feed, Pet, Water... over the animal or tree the mouse is on.
import { tendBubblesFeature } from './tend-bubbles-feature.js?v=89880f7d'; FEATURES.push(tendBubblesFeature);
// #854: Jump off the balcony of an apartment, onto its tower's street (ours).
import { balconyJumpFeature } from './balcony-jump-feature.js?v=837d2aa3'; FEATURES.push(balconyJumpFeature);
// R64: Glitch's pickup rules for notes on a greeting street, the Cup of Water, the Faded Heart and the Conch.
import { groundRulesFeature } from './ground-rules-feature.js?v=1ab2ee91'; FEATURES.push(groundRulesFeature);
// #861: "You discover a useful new item!": the first of a class in the pack (items_added 602-629).
import { itemDiscoveryFeature } from './item-discovery-feature.js?v=4c032b64'; FEATURES.push(itemDiscoveryFeature);
// I378 (#1043): released animals on the Quarter's lot blocks, the same for everyone online (realtime server home_pets.go).
import { quarterPetsMpFeature } from './quarter-pets-mp-feature.js?v=222bf3af'; FEATURES.push(quarterPetsMpFeature);
// #1257: Glitchmas Crackers pulled between players online, settled by the realtime server (cracker.go).
import { crackerMpFeature } from './cracker-mp-feature.js?v=f8a8ebb3'; FEATURES.push(crackerMpFeature);
// The screen rooks of a Rook attack: rooks scratch and peck the screen, the damage heals (RookManager.as; asks rook-attack for rookScreenState).
import { rookScratchFeature } from './rook-scratch-feature.js?v=24d7a06e'; FEATURES.push(rookScratchFeature);
import { chickenScareFeature } from './chicken-scare-feature.js?v=090df52a'; FEATURES.push(chickenScareFeature);
import { gameTeleporterFeature } from './game-teleporter-feature.js?v=ec58afb7'; FEATURES.push(gameTeleporterFeature);
import { levelUpMpFeature } from './level-up-mp-feature.js?v=22659e6d'; FEATURES.push(levelUpMpFeature);
import { badgeNewsMpFeature } from './badge-news-mp-feature.js?v=6e34362e'; FEATURES.push(badgeNewsMpFeature); // I820
import { restartNoticeFeature } from './restart-notice-feature.js?v=2b4c2d8a'; FEATURES.push(restartNoticeFeature); // I823
// G982 Pot Luck Day, part A: the chicken costumes (after seasons-feature, whose seasonOn it asks).
import { potLuckFeature } from './pot-luck-feature.js?v=213dec56'; FEATURES.push(potLuckFeature);
import { potLuckFeastFeature } from './pot-luck-feast-feature.js?v=81eb9943'; FEATURES.push(potLuckFeastFeature);
// G1009 Thanksgiving Day's feast: eat-in-place piles of the week's table food (asks pot-luck-feast for its counts).
import { feastDayFeature } from './feast-day-feature.js?v=ce82c432'; FEATURES.push(feastDayFeature);
// G1375 Light the Glitchmas Tree: the town tree project on Groddle Forest Junction (runs through street-jobs' projectApi).
import { glitchmasTreeFeature } from './glitchmas-tree-feature.js?v=4306cb81'; FEATURES.push(glitchmasTreeFeature);
// G1375 slice 2: the Glitchmas Tree keepsake in a home (Light up / Lights out, its lights over the night).
import { glitchmasKeepsakeFeature } from './glitchmas-keepsake-feature.js?v=d2223d9b'; FEATURES.push(glitchmasKeepsakeFeature);
// #1173 (ours): Light the fire / Put out the fire on a Fireplace in your own home (js/home-fireplace.js).
import { fireplaceFeature } from './fireplace-feature.js?v=edb0953b'; FEATURES.push(fireplaceFeature);
import { calendarFeature } from './calendar-feature.js?v=722d59e1'; FEATURES.push(calendarFeature);
// G1195 Happy New Ur: the countdown at the Groddle midnights of December 31, the show and the party street.
import { newUrFeature } from './new-ur-feature.js?v=ea7160e3'; FEATURES.push(newUrFeature);
import { newUrPartyFeature } from './new-ur-party-feature.js?v=e811b408'; FEATURES.push(newUrPartyFeature);
// Meteor showers and lone shooting stars in the night sky (ours): started from the console, synced by the server.
import { meteorShowerFeature } from './meteor-shower-feature.js?v=5a979b04'; FEATURES.push(meteorShowerFeature);
import { rooftopFeature } from './rooftop-feature.js?v=a00eaa67'; FEATURES.push(rooftopFeature);
// SKY ORB (ours, Austin 2026-12-12): a sun and moon crossing the sky with the clock, for everyone (Settings turns it off).
import { skyOrbFeature } from './sky-orb-feature.js?v=7aea1674'; FEATURES.push(skyOrbFeature);
// #949: the Extremely Rare Items Vendor on Haqiq Cedony at night (ours): solo by the clock, online the server's word.
import { rareVendorFeature } from './rare-vendor-feature.js?v=b1832896'; FEATURES.push(rareVendorFeature);
// I829: online, everybody on the street sees the Rube, Juju Bandit, mail Frog or Smuggler who came to somebody else.
import { streetVisitorsFeature } from './street-visitors-feature.js?v=fdec90c7'; FEATURES.push(streetVisitorsFeature);
// Austin 2026-12-09: the rare vendor's counted rows (99 Imitation Grichmas Yetis): solo per save, online the world's.
import { rareStockFeature } from './rare-stock-feature.js?v=34c45d29'; FEATURES.push(rareStockFeature);
// Lane climblab (ours): the climb lab's wall, rope and panel, only on the lab street (?climblab=).
import { climbLabFeature } from './climb-lab-feature.js?v=3581780b'; FEATURES.push(climbLabFeature);
// I699 (ours): the Big Toolbox and its quest, Every Tool in the Box (js/big-toolbox.js).
import { bigToolboxFeature } from './big-toolbox-feature.js?v=49f289df'; FEATURES.push(bigToolboxFeature);
// A Day's Work: Tiny Speck's unfinished quest of four things in one game day (js/days-work-quest.js).
import { daysWorkFeature } from './days-work-feature.js?v=744b7705'; FEATURES.push(daysWorkFeature);
// I787: how many others online have the same crowd quest, and a button that asks in Global Chat (js/crowd-quests.js).
import { crowdQuestsFeature } from './crowd-quests-feature.js?v=01ba148e'; FEATURES.push(crowdQuestsFeature);
// I465, I574 (ours): break a compound down, and cook with what is in the Refrigerator (js/making.js).
import { makingBreakdownFeature } from './making-breakdown-feature.js?v=5574a1f6'; FEATURES.push(makingBreakdownFeature);
import { makingLarderFeature } from './making-larder-feature.js?v=10ccac8e'; FEATURES.push(makingLarderFeature);
// I893: your own private names for your homes (js/home-names.js).
import { homeNamesFeature } from './home-names-feature.js?v=f3d83a79'; FEATURES.push(homeNamesFeature);
// I847: how many animals live on your home street, and how many fit (js/home-animals.js).
import { homeAnimalsFeature } from './home-animals-feature.js?v=ba288e65'; FEATURES.push(homeAnimalsFeature);
// I779 (ours): what was just sold to a vendor can be bought back (js/vendor-buyback.js).
import { vendorBuybackFeature } from '../vendor-buyback.js?v=939dd040'; FEATURES.push(vendorBuybackFeature);
// I870: up to ten favorite streets with a heart on the Map (js/map-hearts.js); after map-routes, whose stops and pin they keep off.
import { mapHeartsFeature } from './map-hearts-feature.js?v=a76d39a9'; FEATURES.push(mapHeartsFeature);
import { smallPotionFeature } from './small-potion-feature.js?v=00000000'; FEATURES.push(smallPotionFeature);
import { streetObjectsFeature } from './street-objects-feature.js?v=0d426fd8'; FEATURES.push(streetObjectsFeature);
import { realtimeFeature } from './realtime-feature.js?v=389d8afa'; FEATURES.push(realtimeFeature);
import { accountBackupFeature } from './account-backup-feature.js?v=1a869e0a'; FEATURES.push(accountBackupFeature);

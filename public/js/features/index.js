/**
 * Feature registry (see js/feature-host.js). Add a feature by importing it
 * here and appending it to FEATURES; game.js never needs to change.
 * Order matters only for first-answer hooks (enterGate, query, ecologyOverride).
 */

import { questFlagsFeature } from './quest-flags-feature.js?v=17c6ef48';
import { hellFeature } from './hell-feature.js?v=a11c291e';
import { resourceNodesFeature } from './resource-nodes-feature.js?v=3509f251';
import { questOffersFeature } from './quest-offers-feature.js?v=a63d6aa6';
import { meditationFeature } from './meditation-feature.js?v=7b0a7929';
import { teleportationFeature } from './teleportation-feature.js?v=c53ded56';
import { racesFeature } from './races-feature.js?v=b8acba4c';
import { mayhemFeature } from './mayhem-feature.js?v=ab051eb7';
import { crownsFeature } from './crowns-feature.js?v=e48d57be';
import { patchesFeature } from './patches-feature.js?v=8095eb9f';
import { foxesFeature } from './foxes-feature.js?v=beba7f52';
import { heliKittiesFeature } from './heli-kitties-feature.js?v=7522c51d';
import { homesFeature } from './homes-feature.js?v=78eb3fed';
import { rookAttackFeature } from './rook-attack-feature.js?v=12c777b1';
import { streetFurnitureFeature } from './street-furniture-feature.js?v=f00b39df';
import { doorsFeature } from './doors-feature.js?v=7f70e75c';
import { locationEventsFeature } from './location-events-feature.js?v=5649c25c';
import { puzzlesFeature } from './puzzles-feature.js?v=cfe6077f';
import { puzzleScenesFeature } from './puzzle-scenes-feature.js?v=375d6084';
import { streetJobsFeature } from './street-jobs-feature.js?v=9215be0c';
import { imaginationFeature } from './imagination-feature.js?v=32341190';
import { supplyFeature } from './supply-feature.js?v=54c84a4b';
import { giantIconsFeature } from './giant-icons-feature.js?v=88a73873';
import { rubeFeature } from './rube-feature.js?v=83b07638';
import { unlearningFeature } from './unlearning-feature.js?v=468c3583';
import { dropsFeature } from './drops-feature.js?v=824112d7';
import { masterGardenFeature } from './master-garden-feature.js?v=3297baf1';
import { animalHusbandryFeature } from './animal-husbandry-feature.js?v=8940723a';
import { questInstancesFeature } from './quest-instances-feature.js?v=a5cdaf3d';
import { partySpacesFeature } from './party-spaces-feature.js?v=48af932f';
import { seasonsFeature } from './seasons-feature.js?v=6a2e8f9a';
import { cameraModeFeature } from './camera-mode-feature.js?v=fe40ded9';
import { newxpFeature } from './newxp-feature.js?v=ccde6850';
import { streetMinimapFeature } from './street-minimap-feature.js?v=404098ac';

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
import { smugglingFeature } from './smuggling-feature.js?v=9ac8317e'; FEATURES.push(smugglingFeature);
import { homeTowerFeature } from './home-tower-feature.js?v=7f5439ee'; FEATURES.push(homeTowerFeature);
import { secretSpotsFeature } from './secret-spots-feature.js?v=7460b2b7'; FEATURES.push(secretSpotsFeature);
import { musicblocksFeature } from './musicblocks-feature.js?v=0dead875'; FEATURES.push(musicblocksFeature);
import { shrineHintFeature } from './shrine-hint-feature.js?v=69f2dba0'; FEATURES.push(shrineHintFeature);
import { towerRoomsFeature } from './tower-rooms-feature.js?v=3ea6196d'; FEATURES.push(towerRoomsFeature);
import { midTowerFeature } from './mid-tower-feature.js?v=8664b39d'; FEATURES.push(midTowerFeature);
import { treeDeathFeature } from './tree-death-feature.js?v=99ef847a'; FEATURES.push(treeDeathFeature);
import { enchantedForestFeature } from './enchanted-forest-feature.js?v=587e7d6b'; FEATURES.push(enchantedForestFeature);
import { jujuBanditsFeature } from './juju-bandits-feature.js?v=a8d6504c'; FEATURES.push(jujuBanditsFeature);
import { craftybotFeature } from './craftybot-feature.js?v=11d8d62b'; FEATURES.push(craftybotFeature);
import { moodDecayFeature } from './mood-decay-feature.js?v=a1d498c5'; FEATURES.push(moodDecayFeature);
import { animalMoodFeature } from './animal-mood-feature.js?v=735c22ed'; FEATURES.push(animalMoodFeature);
import { butlerFeature } from './butler-feature.js?v=d8adaedd'; FEATURES.push(butlerFeature);
import { mailCourierFeature } from './mail-courier-feature.js?v=383f0793'; FEATURES.push(mailCourierFeature);
import { pouchFeature } from './elemental-pouch-feature.js?v=1f560ca4'; FEATURES.push(pouchFeature);
import { bagsFeature } from './bags-feature.js?v=ef208bf9'; FEATURES.push(bagsFeature);
import { hiSignsFeature } from './hi-signs-feature.js?v=164452eb'; FEATURES.push(hiSignsFeature);
import { gwendolynRoom23Feature } from './gwendolyn-room-23-feature.js?v=f5a97c9c'; FEATURES.push(gwendolynRoom23Feature);
import { cubimalRaceFeature } from './cubimal-race-feature.js?v=97d0f260'; FEATURES.push(cubimalRaceFeature);
import { symphoniousMaximusFeature } from './symphonious-maximus-feature.js?v=515c02ad'; FEATURES.push(symphoniousMaximusFeature);
import { hiddenFloorsFeature } from './hidden-floors-feature.js?v=07c8fe28'; FEATURES.push(hiddenFloorsFeature);
// Glitch's Random Hole (items/random_hole.js): touch one and pop out of another on the same street.
import { randomHolesFeature } from './random-holes-feature.js?v=eb78c0b1'; FEATURES.push(randomHolesFeature);
import { physicsChangersFeature } from './physics-changers-feature.js?v=317c298c'; FEATURES.push(physicsChangersFeature);
import { vicarsPeakFeature } from './vicars-peak-feature.js?v=520faa54'; FEATURES.push(vicarsPeakFeature);
import { thornfadLettersFeature } from './thornfad-letters-feature.js?v=4d72fa87'; FEATURES.push(thornfadLettersFeature);
import { streetToysFeature } from './street-toys-feature.js?v=1ec2563c'; FEATURES.push(streetToysFeature);
import { koulatoJarsFeature } from './koulato-jars-feature.js?v=62e59f50'; FEATURES.push(koulatoJarsFeature);
// #927: a street script's trade with the player (Unnu Slight's dragon eats 80 Broccoli for a Ruby).
import { streetRewardsFeature } from './street-rewards-feature.js?v=44a79768'; FEATURES.push(streetRewardsFeature);
import { rebuiltRoomsFeature } from './rebuilt-rooms-feature.js?v=d6a8957c'; FEATURES.push(rebuiltRoomsFeature);
// I441: the model homes, rebuilt show houses anybody may walk through (js/model-home.js).
import { modelHomeFeature } from './model-home-feature.js?v=2c671d6d'; FEATURES.push(modelHomeFeature);
import { quarterFeature } from './quarter-feature.js?v=39c068f7'; FEATURES.push(quarterFeature);
// #1536: Housing Style Showroom sandbox (inert outside ?showroom= practice copy; before treehouse-feature for treehouseHeld).
import { housingShowroomFeature } from './housing-showroom-feature.js?v=aad7a2d8'; FEATURES.push(housingShowroomFeature);
import { treehouseFeature } from './treehouse-feature.js?v=8df147a3'; FEATURES.push(treehouseFeature);
// Lane treehome1206: the Groddle Gazette, today's copy on one street, needed to buy a treehouse.
import { gazetteFeature } from './gazette-feature.js?v=bad18ba4'; FEATURES.push(gazetteFeature);
import { deadEndsFeature } from './dead-ends-feature.js?v=de43e50d'; FEATURES.push(deadEndsFeature);
import { interrogationRoomFeature } from './interrogation-room-feature.js?v=5a73596a'; FEATURES.push(interrogationRoomFeature);
import { birthdayPartyFeature } from './birthday-party-feature.js?v=5bcd96dd'; FEATURES.push(birthdayPartyFeature);
// The Key Ring (I740, ours, a Testers' Lab opt-in): keys, papers and tickets in one window, off the pack.
// I774 (ours, Austin 2026-12-24): where currants went and came from; kept for everyone, its window a Lab opt-in.
// I838 (ours): one piece of clothing made for a tester (js/made-for-you.js).
import { madeForYouFeature } from './made-for-you-feature.js?v=e90094aa'; FEATURES.push(madeForYouFeature);
import { currantsLedgerFeature } from './currants-ledger-feature.js?v=6d292b54'; FEATURES.push(currantsLedgerFeature);
import { keyRingFeature } from './key-ring-feature.js?v=f285c137'; FEATURES.push(keyRingFeature);
// I780 (ours, Austin 2026-12-24): what the magic rock holds for a full pack slows you; a Lab opt-in.
import { encumberedFeature } from './encumbered-feature.js?v=e14477d7'; FEATURES.push(encumberedFeature);
import { testerLabFeature } from './tester-lab-feature.js?v=7c17524c'; FEATURES.push(testerLabFeature);
import { hostEventFeature } from './host-event-feature.js?v=8fcf2a2d'; FEATURES.push(hostEventFeature);
import { finderFeature } from './finder-feature.js?v=e676c94e'; FEATURES.push(finderFeature);
import { towerFloorsFeature } from './tower-floors-feature.js?v=e305c137'; FEATURES.push(towerFloorsFeature);
import { subwayFeature } from './subway-feature.js?v=66aa0426'; FEATURES.push(subwayFeature);
import { vendorNpcsFeature } from './vendor-npcs-feature.js?v=b00810b2'; FEATURES.push(vendorNpcsFeature);
import { powdersFeature } from './powders-feature.js?v=e067c91e'; FEATURES.push(powdersFeature);
import { itemVerbsFeature } from './item-verbs-feature.js?v=f5fb1548'; FEATURES.push(itemVerbsFeature);
import { artifactsFeature } from './artifacts-feature.js?v=02e55934'; FEATURES.push(artifactsFeature);
import { doorDrinkFeature } from './door-drink-feature.js?v=c5f9210c'; FEATURES.push(doorDrinkFeature);
import { buffTriggersFeature } from './buff-triggers-feature.js?v=45b862ef'; FEATURES.push(buffTriggersFeature);
import { snoConesFeature } from './sno-cones-feature.js?v=3ec68340'; FEATURES.push(snoConesFeature);
import { bureaucraticHallsFeature } from './bureaucratic-halls-feature.js?v=0bb477cc'; FEATURES.push(bureaucraticHallsFeature);
import { potionsFeature } from './potions-feature.js?v=4dbcb04d'; FEATURES.push(potionsFeature);
import { purpleJourneyFeature } from './purple-journey-feature.js?v=8e64c75b'; FEATURES.push(purpleJourneyFeature);
import { smallItemsFeature } from './small-items-feature.js?v=256452e7'; FEATURES.push(smallItemsFeature);
import { crabsFeature } from './crabs-feature.js?v=e196b4e7'; FEATURES.push(crabsFeature);
// G1245 (#661, ours): the Vine Radio on a home street, its Choose music sheet and its music.
import { radioFeature } from './vine-radio-feature.js?v=f5d5e7d0'; FEATURES.push(radioFeature);
import { fireDragonFeature } from './fire-dragon-feature.js?v=e4e86557'; FEATURES.push(fireDragonFeature);
import { hellBarFeature } from './hell-bar-feature.js?v=aacbe1ec'; FEATURES.push(hellBarFeature);
import { machineRoomsFeature } from './machine-rooms-feature.js?v=2793c080'; FEATURES.push(machineRoomsFeature);
import { gardenGuanoFeature } from './garden-guano-feature.js?v=87df1050'; FEATURES.push(gardenGuanoFeature);
import { worldDropFeature } from './world-drop-feature.js?v=27c999b3'; FEATURES.push(worldDropFeature);
import { gardenNoticesFeature } from './garden-notices-feature.js?v=c9025d39'; FEATURES.push(gardenNoticesFeature);
import { soloFeatsFeature } from './solo-feats-feature.js?v=d7fd51b9'; FEATURES.push(soloFeatsFeature);
import { slashCommandsFeature } from './slash-commands-feature.js?v=e8a0fa30'; FEATURES.push(slashCommandsFeature);
import { hellTicketsFeature } from './hell-tickets-feature.js?v=11288ec0'; FEATURES.push(hellTicketsFeature);
// Drinks on Naraka's high ledges (ours from footage, #965): a Spicy Grog in Panka Surazu, an Earthshaker in Mada Tamaha.
import { narakaDrinksFeature } from './naraka-drinks-feature.js?v=f919d635'; FEATURES.push(narakaDrinksFeature);
import { packTreeVerbsFeature } from './pack-tree-verbs-feature.js?v=f6592d2e'; FEATURES.push(packTreeVerbsFeature);
import { packToolVerbsFeature } from './pack-tool-verbs-feature.js?v=07f57ef9'; FEATURES.push(packToolVerbsFeature);
import { streetSpiritsFeature } from './street-spirits-feature.js?v=bc73c786'; FEATURES.push(streetSpiritsFeature);
import { mapRoutesFeature } from './map-routes-feature.js?v=39ee6d6e'; FEATURES.push(mapRoutesFeature);
import { swfFeature } from './swf-feature.js?v=4d72f480'; FEATURES.push(swfFeature);
import { machineArtFeature } from './machine-art-feature.js?v=29681860'; FEATURES.push(machineArtFeature);
import { conversationsFeature } from './conversations-feature.js?v=29aeb750'; FEATURES.push(conversationsFeature);
import { quoinShardsFeature } from './quoin-shards-feature.js?v=50ec155f'; FEATURES.push(quoinShardsFeature);
import { helpMineFeature } from './help-mine-feature.js?v=e0adbfd2'; FEATURES.push(helpMineFeature);
import { familiarDialogFeature } from './familiar-dialog-feature.js?v=12472ae5'; FEATURES.push(familiarDialogFeature);
import { spiritLonelinessFeature } from './spirit-loneliness-feature.js?v=342ff62c'; FEATURES.push(spiritLonelinessFeature);
import { funpickleFeature } from './funpickle-feature.js?v=0c77491e'; FEATURES.push(funpickleFeature);
import { qurazyFeature } from './qurazy-feature.js?v=e97e49d3'; FEATURES.push(qurazyFeature);
import { energyDecayFeature } from './energy-decay-feature.js?v=437cdc29'; FEATURES.push(energyDecayFeature);
import { partyFeature } from './party-feature.js?v=fc85864f'; FEATURES.push(partyFeature);
import { sharedQuoinsFeature } from './shared-quoins-feature.js?v=fb8611bb'; FEATURES.push(sharedQuoinsFeature);
// #1710 (ours, idea I722): the Quoin Focus upgrade card: ignored kinds of quoin turn grey and stay on the street.
import { quoinFocusFeature } from './quoin-focus-feature.js?v=906c0140'; FEATURES.push(quoinFocusFeature);
import { tradeFeature } from './trade-feature.js?v=9f9ab9f8'; FEATURES.push(tradeFeature);
import { ledgerFeature } from './ledger-feature.js?v=95142427'; FEATURES.push(ledgerFeature);
import { vendorFinderFeature } from './vendor-finder-feature.js?v=3d44365c'; FEATURES.push(vendorFinderFeature);
import { buddiesFeature } from './buddies-feature.js?v=3601563c'; FEATURES.push(buddiesFeature);
import { profilesFeature } from './profiles-feature.js?v=15088d6a'; FEATURES.push(profilesFeature);
import { neighboursMpFeature } from './neighbours-mp-feature.js?v=d3e8841b'; FEATURES.push(neighboursMpFeature);
import { questsMpFeature } from './quests-mp-feature.js?v=22d826cf'; FEATURES.push(questsMpFeature);
import { peatQuestMpFeature } from './peat-quest-mp-feature.js?v=c1709345'; FEATURES.push(peatQuestMpFeature);
import { groupsFeature } from './groups-feature.js?v=b5b18bce'; FEATURES.push(groupsFeature);
import { giftsFeature } from './gifts-feature.js?v=a0eec4b8'; FEATURES.push(giftsFeature);
import { auctionsFeature } from './auctions-feature.js?v=29925f54'; FEATURES.push(auctionsFeature);
import { playerMailFeature } from './player-mail-feature.js?v=03004f29'; FEATURES.push(playerMailFeature);
import { followMpFeature } from './follow-mp-feature.js?v=7b51c022'; FEATURES.push(followMpFeature);
import { summonMpFeature } from './summon-mp-feature.js?v=830b3e79'; FEATURES.push(summonMpFeature);
import { greetersFeature } from './greeters-feature.js?v=5e15838d'; FEATURES.push(greetersFeature);
import { hogHaulMpFeature } from './hog-haul-mp-feature.js?v=4cb4370a'; FEATURES.push(hogHaulMpFeature);
import { dropsMpFeature } from './drops-mp-feature.js?v=f6b528f3'; FEATURES.push(dropsMpFeature);
import { gravesMpFeature } from './graves-mp-feature.js?v=d133a5a8'; FEATURES.push(gravesMpFeature);
import { doorKeysFeature } from './door-keys-feature.js?v=9f50de97'; FEATURES.push(doorKeysFeature);
import { spiceStacksFeature } from './spice-stacks-feature.js?v=374e0429'; FEATURES.push(spiceStacksFeature);
import { boardsMpFeature } from './boards-mp-feature.js?v=981cdaa6'; FEATURES.push(boardsMpFeature);
import { bugReportFeature } from './bug-report-feature.js?v=a2fda036'; FEATURES.push(bugReportFeature);
import { playerVerbsMpFeature } from './player-verbs-mp-feature.js?v=0efe20e5'; FEATURES.push(playerVerbsMpFeature);
import { snapsFeature } from './snaps-feature.js?v=d94aab2f'; FEATURES.push(snapsFeature);
import { homeStreetMpFeature } from './home-street-mp-feature.js?v=a41590f4'; FEATURES.push(homeStreetMpFeature);
import { homePoolMpFeature } from './home-pool-mp-feature.js?v=fe51d815'; FEATURES.push(homePoolMpFeature);
import { yardVerbsMpFeature } from './yard-verbs-mp-feature.js?v=55d82820'; FEATURES.push(yardVerbsMpFeature);
import { homeMachinesFeature } from './home-machines-feature.js?v=f0992cb8'; FEATURES.push(homeMachinesFeature);
import { homeStorageFeature } from './home-storage-feature.js?v=f2aaa48c'; FEATURES.push(homeStorageFeature);
// Austin 2026-12-19 (Explainer dec-19-quests-for-finished-features call 3): the Magic Rock's Make It Yours quest.
import { makeItYoursFeature } from './make-it-yours-feature.js?v=68e2e9b7'; FEATURES.push(makeItYoursFeature);
// Austin 2026-12-19 (Explainer dec-19-quests-for-finished-features call 1): the Magic Rock's Finding Your Way quest.
import { findingYourWayFeature } from './finding-your-way-feature.js?v=ef8a6dbd'; FEATURES.push(findingYourWayFeature);
// Ours (ideas I353, I241): sit, lie down and nap on home furniture.
// Ours (I345): one search over the pack, its bags and everything kept at home.
import { itemFinderFeature } from './item-finder-feature.js?v=a3a6be6a'; FEATURES.push(itemFinderFeature);
import { seatsFeature } from './seats-feature.js?v=8eccb73b'; FEATURES.push(seatsFeature);
import { codeModeFeature } from './code-mode-feature.js?v=165d5bfe'; FEATURES.push(codeModeFeature);
import { snapFrameFeature } from './snap-frame-feature.js?v=840f8475'; FEATURES.push(snapFrameFeature);
import { trophyInfoFeature } from './trophy-info-feature.js?v=c3283bb2'; FEATURES.push(trophyInfoFeature);
import { homeLiveFeature } from './home-live-feature.js?v=e8e23487'; FEATURES.push(homeLiveFeature);
import { findSellersFeature } from './find-sellers-feature.js?v=3d79c1d8'; FEATURES.push(findSellersFeature);
import { questVerbsFeature } from './quest-verbs-feature.js?v=89059c3e'; FEATURES.push(questVerbsFeature);
import { itemVerbsMoreFeature } from './item-verbs-more-feature.js?v=7b39d855'; FEATURES.push(itemVerbsMoreFeature);
import { yourLooksFeature } from './your-looks-feature.js?v=0ff7a850'; FEATURES.push(yourLooksFeature);
import { clothingSetsFeature } from './clothing-sets-feature.js?v=43f1f06c'; FEATURES.push(clothingSetsFeature);
import { questPinsFeature } from './quest-pins-feature.js?v=0e07d9a1'; FEATURES.push(questPinsFeature);
// Settings that follow the character (Austin 2026-12-19): Settings' switches, Decorate's grid, list sorts.
import { syncedPrefsFeature } from '../synced-prefs.js?v=8a80caab'; FEATURES.push(syncedPrefsFeature);
// A community map's own items, badges, recipes and quests in the game's systems: before the features that ask them.
import { mapRealFeature } from './map-real-feature.js?v=a661ff86'; FEATURES.push(mapRealFeature);
import { zoneEffectsFeature } from './zone-effects-feature.js?v=90a21e05'; FEATURES.push(zoneEffectsFeature);
import { mapCreaturesFeature } from './map-creatures-feature.js?v=03904785'; FEATURES.push(mapCreaturesFeature);
import { mapGadgetsFeature } from './map-gadgets-feature.js?v=2db91274'; FEATURES.push(mapGadgetsFeature);
import { updateReadyFeature } from './update-ready-feature.js?v=e90b420d'; FEATURES.push(updateReadyFeature);
import { butlerImFeature } from './butler-im-feature.js?v=a26123c9'; FEATURES.push(butlerImFeature);
import { playerImFeature } from './player-im-feature.js?v=00d85573'; FEATURES.push(playerImFeature);
import { chatReactionsFeature } from './chat-reactions-feature.js?v=e80233f8'; FEATURES.push(chatReactionsFeature);
import { chatThreadsFeature } from './chat-threads-feature.js?v=fddb5f6f'; FEATURES.push(chatThreadsFeature);
import { presenceMpFeature } from './presence-mp-feature.js?v=a9b8ff4c'; FEATURES.push(presenceMpFeature);
import { communityMpFeature } from './community-mp-feature.js?v=6c81c6d1'; FEATURES.push(communityMpFeature);
import { questPlateFeature } from './quest-plate-feature.js?v=8082b7d5'; FEATURES.push(questPlateFeature);
import { aggressiveHoeingFeature } from './aggressive-hoeing-feature.js?v=0a0d3370'; FEATURES.push(aggressiveHoeingFeature);
import { partyScrapingFeature } from './party-scraping-feature.js?v=f7cc2bcd'; FEATURES.push(partyScrapingFeature);
import { gardenGnomeFeature } from './garden-gnome-feature.js?v=23244dc3'; FEATURES.push(gardenGnomeFeature);
// The staff pet cat (ours, Austin 2026-12-06): an administrator's Heli Kitty on their home street, online only.
import { petCatFeature } from './pet-cat-feature.js?v=ee2397b9'; FEATURES.push(petCatFeature);
import { collectionTrophiesFeature } from './collection-trophies-feature.js?v=60480d35'; FEATURES.push(collectionTrophiesFeature);
import { recipeMemoryFeature } from './recipe-memory-feature.js?v=c50195fd'; FEATURES.push(recipeMemoryFeature);
import { compoundDiscoveryFeature } from './compound-discovery-feature.js?v=815efc20'; FEATURES.push(compoundDiscoveryFeature);
import { sharedGardensFeature } from './shared-gardens-feature.js?v=cc9e85ad'; FEATURES.push(sharedGardensFeature);
import { sharedPatchesFeature } from './shared-patches-feature.js?v=32821dee'; FEATURES.push(sharedPatchesFeature);
import { cubimalBattleFeature } from './cubimal-battle-feature.js?v=46bb6342'; FEATURES.push(cubimalBattleFeature);
import { chatPurgeFeature } from './chat-purge-feature.js?v=cb6c250d'; FEATURES.push(chatPurgeFeature);
import { streetFixesFeature } from './street-fixes-feature.js?v=f0acce22'; FEATURES.push(streetFixesFeature);
// Lane apttower (Austin 2026-12-12, ours): a restored apartment tower's street and lobby (its street project is street-jobs').
import { apartmentTowerRestoreFeature } from './apartment-tower-restore-feature.js?v=45b48730'; FEATURES.push(apartmentTowerRestoreFeature);
// Lane upkeep (js/upkeep.js): the running cleanup's dirt, laid after the tower look above has put the tower in place.
import { upkeepFeature } from './upkeep-feature.js?v=ebaedf6f'; FEATURES.push(upkeepFeature);
import { skillBubblesFeature } from './skill-bubbles-feature.js?v=6662bb08'; FEATURES.push(skillBubblesFeature);
// G947 (M3): crews on a home street (help mine, help dig); answers help-mine-feature's queries there.
import { homeCrewMpFeature } from './home-crew-mp-feature.js?v=5f071488'; FEATURES.push(homeCrewMpFeature);
// TODAYCARD: the start card's Today panel and nudge for a returning player (asks solo-feats for startCardFeat).
import { startTodayFeature } from './start-today-feature.js?v=40a36e6a'; FEATURES.push(startTodayFeature);
// G1312: a finished Group Hall's street, members only, entered from its lot (street-jobs-feature).
import { groupHallStreetFeature } from './group-hall-street-feature.js?v=df7c840e'; FEATURES.push(groupHallStreetFeature);
// Austin 2026-12-02: the hall work stays off for players until released (js/group-hall-lot.js HALL_FEATURES).
import { hallGatedFeature } from '../group-hall-lot.js?v=69600f67';
// Lane hallsocial1203: a group hall's room to decorate together, its cabinet, its members' shop, the open house and Go to my hall (ours).
import { groupHallSocialFeature } from './group-hall-social-feature.js?v=2ff5a4cd'; FEATURES.push(hallGatedFeature(groupHallSocialFeature));
// Lane hallbooks1203 (ours): Books bound from notes, and a Group Hall's Bookcase and charter wall.
import { hallBooksFeature } from './hall-books-feature.js?v=82cdc273'; FEATURES.push(hallGatedFeature(hallBooksFeature));
// Lane library408 (ours, I408): a Group Hall's Library: its Annex (or build stage) on the hall street and its reading room's bays.
import { hallLibraryFeature } from './hall-library-feature.js?v=789f402f'; FEATURES.push(hallGatedFeature(hallLibraryFeature));
// Lane hallgoals (ours): a group hall's weekly Giant's Request board and its mystery seed (off unless the goals are on too).
import { hallGoalsFeature } from './hall-goals-feature.js?v=962c5ca1'; FEATURES.push(hallGatedFeature(hallGoalsFeature));
// Austin 2026-12-19 (Explainer dec-19-quests-for-finished-features call 2): the Magic Rock's Group Hall tour.
import { hallTourFeature } from './hall-tour-feature.js?v=c61fce00'; FEATURES.push(hallGatedFeature(hallTourFeature));
// Lane hallident (ours): a group's bank and vault, the hall's shared hopper, the crest and the ID card (stage 3, off by default).
import { hallExtrasFeature } from './hall-extras-feature.js?v=c415958e'; FEATURES.push(hallGatedFeature(hallExtrasFeature));
// I414 (ours): the hall's guestbook on its stand in the Hall Room, and at the hall's front.
import { hallGuestbookFeature } from './hall-guestbook-feature.js?v=767f5e1a'; FEATURES.push(hallGatedFeature(hallGuestbookFeature));
// Lane hallshrine (stage 2A, ours): a group hall's shrine to the Giant its members vote for, group favor and its perks.
import { groupHallShrineFeature } from './group-hall-shrine-feature.js?v=7fe4d556'; FEATURES.push(hallGatedFeature(groupHallShrineFeature));
// Community maps (phase A): a player's own map plays sealed (its own streets only), no quests, no Rook.
import { communityMapFeature } from './community-map-feature.js?v=49f38a11'; FEATURES.push(communityMapFeature);
// COMMUNITY MAPS: a map's entrance on a street of Ur, and the way out on the map (js/map-gates.js).
import { mapGateFeature } from './map-gate-feature.js?v=c689f270'; FEATURES.push(mapGateFeature);
// G683: the Moving Box (ready: nothing packs one yet), shown and unpacked in your house.
import { movingBoxFeature } from './moving-box-feature.js?v=b755bac0'; FEATURES.push(movingBoxFeature);
// Links to items and places in chat (Create Link for Chat: the pack card, the Map's street menu).
import { chatGameLinksFeature } from './chat-game-links-feature.js?v=31b647bd'; FEATURES.push(chatGameLinksFeature);
// Snap cards in chat (ours, Austin 2026-12-13): a click on one opens the Snap over the game (js/snap-links.js).
import { chatSnapsFeature } from './chat-snaps-feature.js?v=0f52f897'; FEATURES.push(chatSnapsFeature);
// The Giant's Gut lets you out with a BURP (location.js 289-299).
import { gutBurpFeature } from './gut-burp-feature.js?v=468f0a76'; FEATURES.push(gutBurpFeature);
// The New Day screen's look back at yesterday (inc_daily_history.js): the day's record, kept in the save.
import { dailyHistoryFeature } from './daily-history-feature.js?v=08821d51'; FEATURES.push(dailyHistoryFeature);
// Tend-verb bubbles (AIVManager.as): Feed, Pet, Water... over the animal or tree the mouse is on.
import { tendBubblesFeature } from './tend-bubbles-feature.js?v=9bf59328'; FEATURES.push(tendBubblesFeature);
// #854: Jump off the balcony of an apartment, onto its tower's street (ours).
import { balconyJumpFeature } from './balcony-jump-feature.js?v=a5996e9f'; FEATURES.push(balconyJumpFeature);
// R64: Glitch's pickup rules for notes on a greeting street, the Cup of Water, the Faded Heart and the Conch.
import { groundRulesFeature } from './ground-rules-feature.js?v=018c1456'; FEATURES.push(groundRulesFeature);
// #861: "You discover a useful new item!": the first of a class in the pack (items_added 602-629).
import { itemDiscoveryFeature } from './item-discovery-feature.js?v=651c49ea'; FEATURES.push(itemDiscoveryFeature);
// I378 (#1043): released animals on the Quarter's lot blocks, the same for everyone online (realtime server home_pets.go).
import { quarterPetsMpFeature } from './quarter-pets-mp-feature.js?v=53179e75'; FEATURES.push(quarterPetsMpFeature);
// #1257: Glitchmas Crackers pulled between players online, settled by the realtime server (cracker.go).
import { crackerMpFeature } from './cracker-mp-feature.js?v=eadfd002'; FEATURES.push(crackerMpFeature);
// The screen rooks of a Rook attack: rooks scratch and peck the screen, the damage heals (RookManager.as; asks rook-attack for rookScreenState).
import { rookScratchFeature } from './rook-scratch-feature.js?v=5921ace3'; FEATURES.push(rookScratchFeature);
import { chickenScareFeature } from './chicken-scare-feature.js?v=befe19a0'; FEATURES.push(chickenScareFeature);
import { gameTeleporterFeature } from './game-teleporter-feature.js?v=0fa17384'; FEATURES.push(gameTeleporterFeature);
import { levelUpMpFeature } from './level-up-mp-feature.js?v=22659e6d'; FEATURES.push(levelUpMpFeature);
// G982 Pot Luck Day, part A: the chicken costumes (after seasons-feature, whose seasonOn it asks).
import { potLuckFeature } from './pot-luck-feature.js?v=92fbc31c'; FEATURES.push(potLuckFeature);
import { potLuckFeastFeature } from './pot-luck-feast-feature.js?v=300c0fee'; FEATURES.push(potLuckFeastFeature);
// G1009 Thanksgiving Day's feast: eat-in-place piles of the week's table food (asks pot-luck-feast for its counts).
import { feastDayFeature } from './feast-day-feature.js?v=75e9026a'; FEATURES.push(feastDayFeature);
// G1375 Light the Glitchmas Tree: the town tree project on Groddle Forest Junction (runs through street-jobs' projectApi).
import { glitchmasTreeFeature } from './glitchmas-tree-feature.js?v=8231d7ea'; FEATURES.push(glitchmasTreeFeature);
// G1375 slice 2: the Glitchmas Tree keepsake in a home (Light up / Lights out, its lights over the night).
import { glitchmasKeepsakeFeature } from './glitchmas-keepsake-feature.js?v=b4475ab4'; FEATURES.push(glitchmasKeepsakeFeature);
// #1173 (ours): Light the fire / Put out the fire on a Fireplace in your own home (js/home-fireplace.js).
import { fireplaceFeature } from './fireplace-feature.js?v=a4818a31'; FEATURES.push(fireplaceFeature);
import { calendarFeature } from './calendar-feature.js?v=60d6d596'; FEATURES.push(calendarFeature);
// G1195 Happy New Ur: the countdown at the Groddle midnights of December 31, the show and the party street.
import { newUrFeature } from './new-ur-feature.js?v=a83e1f10'; FEATURES.push(newUrFeature);
import { newUrPartyFeature } from './new-ur-party-feature.js?v=60d0b444'; FEATURES.push(newUrPartyFeature);
// Meteor showers and lone shooting stars in the night sky (ours): started from the console, synced by the server.
import { meteorShowerFeature } from './meteor-shower-feature.js?v=5a979b04'; FEATURES.push(meteorShowerFeature);
import { rooftopFeature } from './rooftop-feature.js?v=a00eaa67'; FEATURES.push(rooftopFeature);
// SKY ORB (ours, Austin 2026-12-12): a sun and moon crossing the sky with the clock, for everyone (Settings turns it off).
import { skyOrbFeature } from './sky-orb-feature.js?v=379bdfa3'; FEATURES.push(skyOrbFeature);
// #949: the Extremely Rare Items Vendor on Haqiq Cedony at night (ours): solo by the clock, online the server's word.
import { rareVendorFeature } from './rare-vendor-feature.js?v=3085c516'; FEATURES.push(rareVendorFeature);
// I829: online, everybody on the street sees the Rube, Juju Bandit, mail Frog or Smuggler who came to somebody else.
import { streetVisitorsFeature } from './street-visitors-feature.js?v=78a4120a'; FEATURES.push(streetVisitorsFeature);
// Austin 2026-12-09: the rare vendor's counted rows (99 Imitation Grichmas Yetis): solo per save, online the world's.
import { rareStockFeature } from './rare-stock-feature.js?v=ea5718dd'; FEATURES.push(rareStockFeature);
// Lane climblab (ours): the climb lab's wall, rope and panel, only on the lab street (?climblab=).
import { climbLabFeature } from './climb-lab-feature.js?v=94f36580'; FEATURES.push(climbLabFeature);
// I699 (ours): the Big Toolbox and its quest, Every Tool in the Box (js/big-toolbox.js).
import { bigToolboxFeature } from './big-toolbox-feature.js?v=eaff733c'; FEATURES.push(bigToolboxFeature);
// A Day's Work: Tiny Speck's unfinished quest of four things in one game day (js/days-work-quest.js).
import { daysWorkFeature } from './days-work-feature.js?v=6603eb2e'; FEATURES.push(daysWorkFeature);
// I465, I574 (ours): break a compound down, and cook with what is in the Refrigerator (js/making.js).
import { makingBreakdownFeature } from './making-breakdown-feature.js?v=7730415c'; FEATURES.push(makingBreakdownFeature);
import { makingLarderFeature } from './making-larder-feature.js?v=98531ced'; FEATURES.push(makingLarderFeature);
// I779 (ours): what was just sold to a vendor can be bought back (js/vendor-buyback.js).
import { vendorBuybackFeature } from '../vendor-buyback.js?v=644ad562'; FEATURES.push(vendorBuybackFeature);
import { streetObjectsFeature } from './street-objects-feature.js?v=dd459a6b'; FEATURES.push(streetObjectsFeature);
import { realtimeFeature } from './realtime-feature.js?v=9a4fd4d6'; FEATURES.push(realtimeFeature);
import { accountBackupFeature } from './account-backup-feature.js?v=a094cd18'; FEATURES.push(accountBackupFeature);

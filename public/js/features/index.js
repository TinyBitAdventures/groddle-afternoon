/**
 * Feature registry (see js/feature-host.js). Add a feature by importing it
 * here and appending it to FEATURES; game.js never needs to change.
 * Order matters only for first-answer hooks (enterGate, query, ecologyOverride).
 */

import { questFlagsFeature } from './quest-flags-feature.js?v=17c6ef48';
import { hellFeature } from './hell-feature.js?v=2a7d50e4';
import { resourceNodesFeature } from './resource-nodes-feature.js?v=74a8df3d';
import { questOffersFeature } from './quest-offers-feature.js?v=4244ddbe';
import { meditationFeature } from './meditation-feature.js?v=f76ac74a';
import { teleportationFeature } from './teleportation-feature.js?v=a10c0ed3';
import { racesFeature } from './races-feature.js?v=fde8ab03';
import { mayhemFeature } from './mayhem-feature.js?v=230c3ee9';
import { crownsFeature } from './crowns-feature.js?v=3500eff3';
import { patchesFeature } from './patches-feature.js?v=13143de3';
import { foxesFeature } from './foxes-feature.js?v=1569224c';
import { heliKittiesFeature } from './heli-kitties-feature.js?v=649761f3';
import { homesFeature } from './homes-feature.js?v=f09d3447';
import { rookAttackFeature } from './rook-attack-feature.js?v=037c3466';
import { streetFurnitureFeature } from './street-furniture-feature.js?v=3e8646ec';
import { doorsFeature } from './doors-feature.js?v=170a3677';
import { locationEventsFeature } from './location-events-feature.js?v=ad5a1e8d';
import { puzzlesFeature } from './puzzles-feature.js?v=250e8fab';
import { puzzleScenesFeature } from './puzzle-scenes-feature.js?v=a9f6a883';
import { streetJobsFeature } from './street-jobs-feature.js?v=1de98666';
import { imaginationFeature } from './imagination-feature.js?v=1b795c78';
import { supplyFeature } from './supply-feature.js?v=1927a78d';
import { giantIconsFeature } from './giant-icons-feature.js?v=80bda4e2';
import { rubeFeature } from './rube-feature.js?v=cb022f08';
import { unlearningFeature } from './unlearning-feature.js?v=40a023b5';
import { dropsFeature } from './drops-feature.js?v=465104f8';
import { masterGardenFeature } from './master-garden-feature.js?v=7ca83ac9';
import { animalHusbandryFeature } from './animal-husbandry-feature.js?v=d2de7c6a';
import { questInstancesFeature } from './quest-instances-feature.js?v=c658e06c';
import { partySpacesFeature } from './party-spaces-feature.js?v=9a84e1e9';
import { seasonsFeature } from './seasons-feature.js?v=f9d1d81c';
import { cameraModeFeature } from './camera-mode-feature.js?v=55d85c2e';
import { newxpFeature } from './newxp-feature.js?v=51742594';
import { streetMinimapFeature } from './street-minimap-feature.js?v=6d931886';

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
import { smugglingFeature } from './smuggling-feature.js?v=937618df'; FEATURES.push(smugglingFeature);
import { homeTowerFeature } from './home-tower-feature.js?v=f4359ea0'; FEATURES.push(homeTowerFeature);
import { secretSpotsFeature } from './secret-spots-feature.js?v=ccfc1f89'; FEATURES.push(secretSpotsFeature);
import { musicblocksFeature } from './musicblocks-feature.js?v=225654f1'; FEATURES.push(musicblocksFeature);
import { shrineHintFeature } from './shrine-hint-feature.js?v=ff9b5f8e'; FEATURES.push(shrineHintFeature);
import { towerRoomsFeature } from './tower-rooms-feature.js?v=a9eaa644'; FEATURES.push(towerRoomsFeature);
import { midTowerFeature } from './mid-tower-feature.js?v=d3675f1f'; FEATURES.push(midTowerFeature);
import { treeDeathFeature } from './tree-death-feature.js?v=2566235e'; FEATURES.push(treeDeathFeature);
import { enchantedForestFeature } from './enchanted-forest-feature.js?v=f5aa7f22'; FEATURES.push(enchantedForestFeature);
import { jujuBanditsFeature } from './juju-bandits-feature.js?v=bb21fc90'; FEATURES.push(jujuBanditsFeature);
import { craftybotFeature } from './craftybot-feature.js?v=33e0ab9b'; FEATURES.push(craftybotFeature);
import { moodDecayFeature } from './mood-decay-feature.js?v=2a75234e'; FEATURES.push(moodDecayFeature);
import { animalMoodFeature } from './animal-mood-feature.js?v=fd10c16f'; FEATURES.push(animalMoodFeature);
import { butlerFeature } from './butler-feature.js?v=65c9f185'; FEATURES.push(butlerFeature);
import { mailCourierFeature } from './mail-courier-feature.js?v=8968837f'; FEATURES.push(mailCourierFeature);
import { pouchFeature } from './elemental-pouch-feature.js?v=fef7b072'; FEATURES.push(pouchFeature);
import { bagsFeature } from './bags-feature.js?v=bbb7479f'; FEATURES.push(bagsFeature);
import { hiSignsFeature } from './hi-signs-feature.js?v=f025d963'; FEATURES.push(hiSignsFeature);
import { gwendolynRoom23Feature } from './gwendolyn-room-23-feature.js?v=348c3488'; FEATURES.push(gwendolynRoom23Feature);
import { cubimalRaceFeature } from './cubimal-race-feature.js?v=5a788de3'; FEATURES.push(cubimalRaceFeature);
import { symphoniousMaximusFeature } from './symphonious-maximus-feature.js?v=515c02ad'; FEATURES.push(symphoniousMaximusFeature);
import { hiddenFloorsFeature } from './hidden-floors-feature.js?v=ba054cc8'; FEATURES.push(hiddenFloorsFeature);
// Glitch's Random Hole (items/random_hole.js): touch one and pop out of another on the same street.
import { randomHolesFeature } from './random-holes-feature.js?v=158bde33'; FEATURES.push(randomHolesFeature);
import { physicsChangersFeature } from './physics-changers-feature.js?v=d7219505'; FEATURES.push(physicsChangersFeature);
import { vicarsPeakFeature } from './vicars-peak-feature.js?v=d10b369a'; FEATURES.push(vicarsPeakFeature);
import { thornfadLettersFeature } from './thornfad-letters-feature.js?v=680a03ee'; FEATURES.push(thornfadLettersFeature);
import { streetToysFeature } from './street-toys-feature.js?v=0abd6954'; FEATURES.push(streetToysFeature);
import { koulatoJarsFeature } from './koulato-jars-feature.js?v=9eaf9642'; FEATURES.push(koulatoJarsFeature);
// #927: a street script's trade with the player (Unnu Slight's dragon eats 80 Broccoli for a Ruby).
import { streetRewardsFeature } from './street-rewards-feature.js?v=72b50a1a'; FEATURES.push(streetRewardsFeature);
import { rebuiltRoomsFeature } from './rebuilt-rooms-feature.js?v=b55a0c53'; FEATURES.push(rebuiltRoomsFeature);
// I441: the model homes, rebuilt show houses anybody may walk through (js/model-home.js).
import { modelHomeFeature } from './model-home-feature.js?v=f2734a3c'; FEATURES.push(modelHomeFeature);
// I1391: sliding down the snowy roofs (js/roof-slide.js).
import { roofSlideFeature } from './roof-slide-feature.js?v=db0ef68e'; FEATURES.push(roofSlideFeature);
import { quarterFeature } from './quarter-feature.js?v=aa66089a'; FEATURES.push(quarterFeature);
// #1536: Housing Style Showroom sandbox (inert outside ?showroom= practice copy; before treehouse-feature for treehouseHeld).
import { housingShowroomFeature } from './housing-showroom-feature.js?v=5c910688'; FEATURES.push(housingShowroomFeature);
import { treehouseFeature } from './treehouse-feature.js?v=cd8d06b5'; FEATURES.push(treehouseFeature);
// Lane treehome1206: the Groddle Gazette, today's copy on one street, needed to buy a treehouse.
import { gazetteFeature } from './gazette-feature.js?v=a9f997d0'; FEATURES.push(gazetteFeature);
import { deadEndsFeature } from './dead-ends-feature.js?v=f6827b62'; FEATURES.push(deadEndsFeature);
import { interrogationRoomFeature } from './interrogation-room-feature.js?v=5f56e6ae'; FEATURES.push(interrogationRoomFeature);
import { birthdayPartyFeature } from './birthday-party-feature.js?v=79ab8552'; FEATURES.push(birthdayPartyFeature);
// The Key Ring (I740, ours, a Testers' Lab opt-in): keys, papers and tickets in one window, off the pack.
// I774 (ours, Austin 2026-12-24): where currants went and came from; kept for everyone, its window a Lab opt-in.
// I838 (ours): one piece of clothing made for a tester (js/made-for-you.js).
import { madeForYouFeature } from './made-for-you-feature.js?v=d6ae8321'; FEATURES.push(madeForYouFeature);
import { currantsLedgerFeature } from './currants-ledger-feature.js?v=3d9152f7'; FEATURES.push(currantsLedgerFeature);
import { keyRingFeature } from './key-ring-feature.js?v=7daf453a'; FEATURES.push(keyRingFeature);
// I780 (ours, Austin 2026-12-24): what the magic rock holds for a full pack slows you; a Lab opt-in.
import { encumberedFeature } from './encumbered-feature.js?v=dd65b761'; FEATURES.push(encumberedFeature);
import { placesSignpostFeature } from './places-signpost-feature.js?v=2d0ded0b'; FEATURES.push(placesSignpostFeature);
// I1328 (ours, Austin 2026-12-30): two players swap homes; a Lab opt-in.
import { homeSwapFeature } from './home-swap-feature.js?v=87649e98'; FEATURES.push(homeSwapFeature);
import { testerLabFeature } from './tester-lab-feature.js?v=6120bef4'; FEATURES.push(testerLabFeature);
import { hostEventFeature } from './host-event-feature.js?v=2821e9cb'; FEATURES.push(hostEventFeature);
import { finderFeature } from './finder-feature.js?v=91c426eb'; FEATURES.push(finderFeature);
import { towerFloorsFeature } from './tower-floors-feature.js?v=949c2134'; FEATURES.push(towerFloorsFeature);
import { subwayFeature } from './subway-feature.js?v=31b30411'; FEATURES.push(subwayFeature);
import { vendorNpcsFeature } from './vendor-npcs-feature.js?v=3db970c6'; FEATURES.push(vendorNpcsFeature);
import { powdersFeature } from './powders-feature.js?v=05b8e967'; FEATURES.push(powdersFeature);
import { itemVerbsFeature } from './item-verbs-feature.js?v=dd44aea5'; FEATURES.push(itemVerbsFeature);
import { artifactsFeature } from './artifacts-feature.js?v=796350f0'; FEATURES.push(artifactsFeature);
import { doorDrinkFeature } from './door-drink-feature.js?v=a88a742c'; FEATURES.push(doorDrinkFeature);
import { buffTriggersFeature } from './buff-triggers-feature.js?v=65e2a520'; FEATURES.push(buffTriggersFeature);
import { snoConesFeature } from './sno-cones-feature.js?v=1cdeca48'; FEATURES.push(snoConesFeature);
import { bureaucraticHallsFeature } from './bureaucratic-halls-feature.js?v=35a76634'; FEATURES.push(bureaucraticHallsFeature);
import { potionsFeature } from './potions-feature.js?v=22152979'; FEATURES.push(potionsFeature);
import { purpleJourneyFeature } from './purple-journey-feature.js?v=22447db9'; FEATURES.push(purpleJourneyFeature);
import { smallItemsFeature } from './small-items-feature.js?v=bd2ad0cc'; FEATURES.push(smallItemsFeature);
import { crabsFeature } from './crabs-feature.js?v=4a43e90e'; FEATURES.push(crabsFeature);
// G1245 (#661, ours): the Vine Radio on a home street, its Choose music sheet and its music.
import { radioFeature } from './vine-radio-feature.js?v=a765d6ac'; FEATURES.push(radioFeature);
import { fireDragonFeature } from './fire-dragon-feature.js?v=d84cf91d'; FEATURES.push(fireDragonFeature);
import { hellBarFeature } from './hell-bar-feature.js?v=bd3415bd'; FEATURES.push(hellBarFeature);
import { machineRoomsFeature } from './machine-rooms-feature.js?v=19e0c848'; FEATURES.push(machineRoomsFeature);
import { gardenGuanoFeature } from './garden-guano-feature.js?v=702cfbe2'; FEATURES.push(gardenGuanoFeature);
import { worldDropFeature } from './world-drop-feature.js?v=e13d8869'; FEATURES.push(worldDropFeature);
import { gardenNoticesFeature } from './garden-notices-feature.js?v=889459a9'; FEATURES.push(gardenNoticesFeature);
import { soloFeatsFeature } from './solo-feats-feature.js?v=16d9cb1a'; FEATURES.push(soloFeatsFeature);
import { slashCommandsFeature } from './slash-commands-feature.js?v=0fec8a48'; FEATURES.push(slashCommandsFeature);
import { hellTicketsFeature } from './hell-tickets-feature.js?v=a71f423e'; FEATURES.push(hellTicketsFeature);
// Drinks on Naraka's high ledges (ours from footage, #965): a Spicy Grog in Panka Surazu, an Earthshaker in Mada Tamaha.
import { narakaDrinksFeature } from './naraka-drinks-feature.js?v=72763c7e'; FEATURES.push(narakaDrinksFeature);
import { packTreeVerbsFeature } from './pack-tree-verbs-feature.js?v=54f4e457'; FEATURES.push(packTreeVerbsFeature);
import { packToolVerbsFeature } from './pack-tool-verbs-feature.js?v=39fe192f'; FEATURES.push(packToolVerbsFeature);
import { streetSpiritsFeature } from './street-spirits-feature.js?v=8730374a'; FEATURES.push(streetSpiritsFeature);
import { mapRoutesFeature } from './map-routes-feature.js?v=9a928d64'; FEATURES.push(mapRoutesFeature);
import { swfFeature } from './swf-feature.js?v=86aad21e'; FEATURES.push(swfFeature);
import { machineArtFeature } from './machine-art-feature.js?v=c4a0c091'; FEATURES.push(machineArtFeature);
import { conversationsFeature } from './conversations-feature.js?v=a4e318d3'; FEATURES.push(conversationsFeature);
import { quoinShardsFeature } from './quoin-shards-feature.js?v=bef8d81f'; FEATURES.push(quoinShardsFeature);
import { helpMineFeature } from './help-mine-feature.js?v=649a805a'; FEATURES.push(helpMineFeature);
import { familiarDialogFeature } from './familiar-dialog-feature.js?v=12472ae5'; FEATURES.push(familiarDialogFeature);
import { spiritLonelinessFeature } from './spirit-loneliness-feature.js?v=8a289010'; FEATURES.push(spiritLonelinessFeature);
import { funpickleFeature } from './funpickle-feature.js?v=0bdcc220'; FEATURES.push(funpickleFeature);
import { qurazyFeature } from './qurazy-feature.js?v=9abce957'; FEATURES.push(qurazyFeature);
import { energyDecayFeature } from './energy-decay-feature.js?v=834f4d67'; FEATURES.push(energyDecayFeature);
import { partyFeature } from './party-feature.js?v=a7abcbf5'; FEATURES.push(partyFeature);
import { sharedQuoinsFeature } from './shared-quoins-feature.js?v=f759c3ef'; FEATURES.push(sharedQuoinsFeature);
// #1710 (ours, idea I722): the Quoin Focus upgrade card: ignored kinds of quoin turn grey and stay on the street.
import { quoinFocusFeature } from './quoin-focus-feature.js?v=e6be077d'; FEATURES.push(quoinFocusFeature);
import { tradeFeature } from './trade-feature.js?v=16ca6b59'; FEATURES.push(tradeFeature);
import { ledgerFeature } from './ledger-feature.js?v=3cb69cfa'; FEATURES.push(ledgerFeature);
import { vendorFinderFeature } from './vendor-finder-feature.js?v=71bb7fdc'; FEATURES.push(vendorFinderFeature);
import { buddiesFeature } from './buddies-feature.js?v=35899b64'; FEATURES.push(buddiesFeature);
import { profilesFeature } from './profiles-feature.js?v=9e5d065e'; FEATURES.push(profilesFeature);
import { neighboursMpFeature } from './neighbours-mp-feature.js?v=84d53505'; FEATURES.push(neighboursMpFeature);
import { questsMpFeature } from './quests-mp-feature.js?v=831ef3a5'; FEATURES.push(questsMpFeature);
import { peatQuestMpFeature } from './peat-quest-mp-feature.js?v=b451d41f'; FEATURES.push(peatQuestMpFeature);
import { groupsFeature } from './groups-feature.js?v=53d7c58f'; FEATURES.push(groupsFeature);
import { giftsFeature } from './gifts-feature.js?v=963c3ae0'; FEATURES.push(giftsFeature);
import { auctionsFeature } from './auctions-feature.js?v=fb73452c'; FEATURES.push(auctionsFeature);
import { playerMailFeature } from './player-mail-feature.js?v=12c25f1e'; FEATURES.push(playerMailFeature);
import { followMpFeature } from './follow-mp-feature.js?v=a3984b6c'; FEATURES.push(followMpFeature);
import { summonMpFeature } from './summon-mp-feature.js?v=e2e5e6ee'; FEATURES.push(summonMpFeature);
import { greetersFeature } from './greeters-feature.js?v=0216911b'; FEATURES.push(greetersFeature);
import { hogHaulMpFeature } from './hog-haul-mp-feature.js?v=e462f562'; FEATURES.push(hogHaulMpFeature);
import { dropsMpFeature } from './drops-mp-feature.js?v=46a45aad'; FEATURES.push(dropsMpFeature);
import { gravesMpFeature } from './graves-mp-feature.js?v=1c82adb5'; FEATURES.push(gravesMpFeature);
import { doorKeysFeature } from './door-keys-feature.js?v=ca9ce872'; FEATURES.push(doorKeysFeature);
import { spiceStacksFeature } from './spice-stacks-feature.js?v=b8c7544d'; FEATURES.push(spiceStacksFeature);
import { boardsMpFeature } from './boards-mp-feature.js?v=416fe951'; FEATURES.push(boardsMpFeature);
import { bugReportFeature } from './bug-report-feature.js?v=97de6024'; FEATURES.push(bugReportFeature);
import { playerVerbsMpFeature } from './player-verbs-mp-feature.js?v=9b6595cd'; FEATURES.push(playerVerbsMpFeature);
import { snapsFeature } from './snaps-feature.js?v=f21379ce'; FEATURES.push(snapsFeature);
import { homeStreetMpFeature } from './home-street-mp-feature.js?v=6117413f'; FEATURES.push(homeStreetMpFeature);
import { homePoolMpFeature } from './home-pool-mp-feature.js?v=fe51d815'; FEATURES.push(homePoolMpFeature);
import { yardVerbsMpFeature } from './yard-verbs-mp-feature.js?v=68e684a2'; FEATURES.push(yardVerbsMpFeature);
import { homeMachinesFeature } from './home-machines-feature.js?v=cce1a8a0'; FEATURES.push(homeMachinesFeature);
import { homeStorageFeature } from './home-storage-feature.js?v=d4449a99'; FEATURES.push(homeStorageFeature);
// Austin 2026-12-19 (Explainer dec-19-quests-for-finished-features call 3): the Magic Rock's Make It Yours quest.
import { makeItYoursFeature } from './make-it-yours-feature.js?v=35281b49'; FEATURES.push(makeItYoursFeature);
// Austin 2026-12-19 (Explainer dec-19-quests-for-finished-features call 1): the Magic Rock's Finding Your Way quest.
import { findingYourWayFeature } from './finding-your-way-feature.js?v=ad66a2c2'; FEATURES.push(findingYourWayFeature);
// Ours (ideas I353, I241): sit, lie down and nap on home furniture.
// Ours (I345): one search over the pack, its bags and everything kept at home.
import { itemFinderFeature } from './item-finder-feature.js?v=d120527d'; FEATURES.push(itemFinderFeature);
import { seatsFeature } from './seats-feature.js?v=0a2f5532'; FEATURES.push(seatsFeature);
import { codeModeFeature } from './code-mode-feature.js?v=836f3121'; FEATURES.push(codeModeFeature);
import { snapFrameFeature } from './snap-frame-feature.js?v=0208c0f7'; FEATURES.push(snapFrameFeature);
import { trophyInfoFeature } from './trophy-info-feature.js?v=29dfe4da'; FEATURES.push(trophyInfoFeature);
import { homeLiveFeature } from './home-live-feature.js?v=a19baa3a'; FEATURES.push(homeLiveFeature);
import { findSellersFeature } from './find-sellers-feature.js?v=54e1d191'; FEATURES.push(findSellersFeature);
import { questVerbsFeature } from './quest-verbs-feature.js?v=59dc06a2'; FEATURES.push(questVerbsFeature);
import { itemVerbsMoreFeature } from './item-verbs-more-feature.js?v=b3e87bea'; FEATURES.push(itemVerbsMoreFeature);
import { yourLooksFeature } from './your-looks-feature.js?v=4253b5cd'; FEATURES.push(yourLooksFeature);
import { clothingSetsFeature } from './clothing-sets-feature.js?v=e494b2e2'; FEATURES.push(clothingSetsFeature);
import { questPinsFeature } from './quest-pins-feature.js?v=0e07d9a1'; FEATURES.push(questPinsFeature);
// I1357 (ours): Track this: what a project's part or a recipe takes, as a goal in Quests (js/make-goals.js).
import { makeGoalsFeature } from './make-goals-feature.js?v=6030e5fb'; FEATURES.push(makeGoalsFeature);
// Settings that follow the character (Austin 2026-12-19): Settings' switches, Decorate's grid, list sorts.
import { syncedPrefsFeature } from '../synced-prefs.js?v=eb00fe3b'; FEATURES.push(syncedPrefsFeature);
// A community map's own items, badges, recipes and quests in the game's systems: before the features that ask them.
import { mapRealFeature } from './map-real-feature.js?v=7c1dccb8'; FEATURES.push(mapRealFeature);
import { zoneEffectsFeature } from './zone-effects-feature.js?v=347d88e0'; FEATURES.push(zoneEffectsFeature);
import { mapCreaturesFeature } from './map-creatures-feature.js?v=ebbe87cc'; FEATURES.push(mapCreaturesFeature);
import { mapGadgetsFeature } from './map-gadgets-feature.js?v=eb936073'; FEATURES.push(mapGadgetsFeature);
import { updateReadyFeature } from './update-ready-feature.js?v=64bd66d3'; FEATURES.push(updateReadyFeature);
import { butlerImFeature } from './butler-im-feature.js?v=688618a2'; FEATURES.push(butlerImFeature);
import { playerImFeature } from './player-im-feature.js?v=b90735a8'; FEATURES.push(playerImFeature);
import { chatReactionsFeature } from './chat-reactions-feature.js?v=009b9d7b'; FEATURES.push(chatReactionsFeature);
import { chatThreadsFeature } from './chat-threads-feature.js?v=ab05d86e'; FEATURES.push(chatThreadsFeature);
import { presenceMpFeature } from './presence-mp-feature.js?v=23678ced'; FEATURES.push(presenceMpFeature);
import { nameColourFeature } from './name-colour-feature.js?v=fb581c93'; FEATURES.push(nameColourFeature);
import { chatTypingFeature } from './chat-typing-feature.js?v=d3459827'; FEATURES.push(chatTypingFeature);
import { chatExtrasFeature } from './chat-extras-feature.js?v=55899cc8'; FEATURES.push(chatExtrasFeature);
import { chatSearchFeature } from './chat-search-feature.js?v=c8ebf6c7'; FEATURES.push(chatSearchFeature);
import { communityMpFeature } from './community-mp-feature.js?v=607fcc95'; FEATURES.push(communityMpFeature);
import { questPlateFeature } from './quest-plate-feature.js?v=8082b7d5'; FEATURES.push(questPlateFeature);
import { aggressiveHoeingFeature } from './aggressive-hoeing-feature.js?v=6a26d6ce'; FEATURES.push(aggressiveHoeingFeature);
import { partyScrapingFeature } from './party-scraping-feature.js?v=aef0f2c9'; FEATURES.push(partyScrapingFeature);
import { gardenGnomeFeature } from './garden-gnome-feature.js?v=99cb5010'; FEATURES.push(gardenGnomeFeature);
// The staff pet cat (ours, Austin 2026-12-06): an administrator's Heli Kitty on their home street, online only.
import { petCatFeature } from './pet-cat-feature.js?v=0b1b0a63'; FEATURES.push(petCatFeature);
import { collectionTrophiesFeature } from './collection-trophies-feature.js?v=57d0b747'; FEATURES.push(collectionTrophiesFeature);
import { recipeMemoryFeature } from './recipe-memory-feature.js?v=0defd4ac'; FEATURES.push(recipeMemoryFeature);
import { compoundDiscoveryFeature } from './compound-discovery-feature.js?v=bd03e0ba'; FEATURES.push(compoundDiscoveryFeature);
import { sharedGardensFeature } from './shared-gardens-feature.js?v=6f438112'; FEATURES.push(sharedGardensFeature);
import { sharedPatchesFeature } from './shared-patches-feature.js?v=fe87fc63'; FEATURES.push(sharedPatchesFeature);
import { cubimalBattleFeature } from './cubimal-battle-feature.js?v=33726189'; FEATURES.push(cubimalBattleFeature);
import { chatPurgeFeature } from './chat-purge-feature.js?v=cb6c250d'; FEATURES.push(chatPurgeFeature);
import { streetFixesFeature } from './street-fixes-feature.js?v=f0204041'; FEATURES.push(streetFixesFeature);
// Lane apttower (Austin 2026-12-12, ours): a restored apartment tower's street and lobby (its street project is street-jobs').
import { apartmentTowerRestoreFeature } from './apartment-tower-restore-feature.js?v=4da4e355'; FEATURES.push(apartmentTowerRestoreFeature);
// Lane upkeep (js/upkeep.js): the running cleanup's dirt, laid after the tower look above has put the tower in place.
import { upkeepFeature } from './upkeep-feature.js?v=e21b5611'; FEATURES.push(upkeepFeature);
import { skillBubblesFeature } from './skill-bubbles-feature.js?v=1022b731'; FEATURES.push(skillBubblesFeature);
// G947 (M3): crews on a home street (help mine, help dig); answers help-mine-feature's queries there.
import { homeCrewMpFeature } from './home-crew-mp-feature.js?v=b6abff82'; FEATURES.push(homeCrewMpFeature);
// TODAYCARD: the start card's Today panel and nudge for a returning player (asks solo-feats for startCardFeat).
import { startTodayFeature } from './start-today-feature.js?v=1f906869'; FEATURES.push(startTodayFeature);
// G1312: a finished Group Hall's street, members only, entered from its lot (street-jobs-feature).
import { groupHallStreetFeature } from './group-hall-street-feature.js?v=5da060f9'; FEATURES.push(groupHallStreetFeature);
// Austin 2026-12-02: the hall work stays off for players until released (js/group-hall-lot.js HALL_FEATURES).
import { hallGatedFeature } from '../group-hall-lot.js?v=69600f67';
// Lane hallsocial1203: a group hall's room to decorate together, its cabinet, its members' shop, the open house and Go to my hall (ours).
import { groupHallSocialFeature } from './group-hall-social-feature.js?v=4e636372'; FEATURES.push(hallGatedFeature(groupHallSocialFeature));
// Lane hallbooks1203 (ours): Books bound from notes, and a Group Hall's Bookcase and charter wall.
import { hallBooksFeature } from './hall-books-feature.js?v=98f4c06a'; FEATURES.push(hallGatedFeature(hallBooksFeature));
// Lane library408 (ours, I408): a Group Hall's Library: its Annex (or build stage) on the hall street and its reading room's bays.
import { hallLibraryFeature } from './hall-library-feature.js?v=9b7f4176'; FEATURES.push(hallGatedFeature(hallLibraryFeature));
// Lane hallgoals (ours): a group hall's weekly Giant's Request board and its mystery seed (off unless the goals are on too).
import { hallGoalsFeature } from './hall-goals-feature.js?v=f38e9a81'; FEATURES.push(hallGatedFeature(hallGoalsFeature));
// Austin 2026-12-19 (Explainer dec-19-quests-for-finished-features call 2): the Magic Rock's Group Hall tour.
import { hallTourFeature } from './hall-tour-feature.js?v=bd0216bf'; FEATURES.push(hallGatedFeature(hallTourFeature));
// Lane hallident (ours): a group's bank and vault, the hall's shared hopper, the crest and the ID card (stage 3, off by default).
import { hallExtrasFeature } from './hall-extras-feature.js?v=f7be0dd8'; FEATURES.push(hallGatedFeature(hallExtrasFeature));
// I1226 (ours): the hall's sign outside says who the group is and how to join.
import { hallSignAboutFeature } from './hall-sign-about-feature.js?v=0c0d66ce'; FEATURES.push(hallGatedFeature(hallSignAboutFeature));
// I414 (ours): the hall's guestbook on its stand in the Hall Room, and at the hall's front.
import { hallGuestbookFeature } from './hall-guestbook-feature.js?v=d4c8fb47'; FEATURES.push(hallGatedFeature(hallGuestbookFeature));
// I948 (ours): the Hall Radio, which everyone in the Hall Room hears together.
import { hallRadioFeature } from './hall-radio-feature.js?v=5c2d8898'; FEATURES.push(hallGatedFeature(hallRadioFeature));
// The same guestbook on the ground floor of a player's Tower (Austin 2026-12-28).
import { towerGuestbookFeature } from './tower-guestbook-feature.js?v=4a18cc2d'; FEATURES.push(towerGuestbookFeature);
// Lane hallshrine (stage 2A, ours): a group hall's shrine to the Giant its members vote for, group favor and its perks.
import { groupHallShrineFeature } from './group-hall-shrine-feature.js?v=228c07a7'; FEATURES.push(hallGatedFeature(groupHallShrineFeature));
// Community maps (phase A): a player's own map plays sealed (its own streets only), no quests, no Rook.
import { communityMapFeature } from './community-map-feature.js?v=67f95090'; FEATURES.push(communityMapFeature);
// COMMUNITY MAPS: a map's entrance on a street of Ur, and the way out on the map (js/map-gates.js).
import { mapGateFeature } from './map-gate-feature.js?v=6c64f575'; FEATURES.push(mapGateFeature);
// G683: the Moving Box (ready: nothing packs one yet), shown and unpacked in your house.
import { movingBoxFeature } from './moving-box-feature.js?v=659aebcd'; FEATURES.push(movingBoxFeature);
// Links to items and places in chat (Create Link for Chat: the pack card, the Map's street menu).
import { chatGameLinksFeature } from './chat-game-links-feature.js?v=e292995a'; FEATURES.push(chatGameLinksFeature);
// Snap cards in chat (ours, Austin 2026-12-13): a click on one opens the Snap over the game (js/snap-links.js).
import { chatSnapsFeature } from './chat-snaps-feature.js?v=bc948165'; FEATURES.push(chatSnapsFeature);
// The Giant's Gut lets you out with a BURP (location.js 289-299).
import { gutBurpFeature } from './gut-burp-feature.js?v=468f0a76'; FEATURES.push(gutBurpFeature);
// The New Day screen's look back at yesterday (inc_daily_history.js): the day's record, kept in the save.
import { dailyHistoryFeature } from './daily-history-feature.js?v=c11a64ea'; FEATURES.push(dailyHistoryFeature);
// Tend-verb bubbles (AIVManager.as): Feed, Pet, Water... over the animal or tree the mouse is on.
import { tendBubblesFeature } from './tend-bubbles-feature.js?v=6ef739f7'; FEATURES.push(tendBubblesFeature);
// #854: Jump off the balcony of an apartment, onto its tower's street (ours).
import { balconyJumpFeature } from './balcony-jump-feature.js?v=77656cc0'; FEATURES.push(balconyJumpFeature);
// R64: Glitch's pickup rules for notes on a greeting street, the Cup of Water, the Faded Heart and the Conch.
import { groundRulesFeature } from './ground-rules-feature.js?v=e6f287a1'; FEATURES.push(groundRulesFeature);
// #861: "You discover a useful new item!": the first of a class in the pack (items_added 602-629).
import { itemDiscoveryFeature } from './item-discovery-feature.js?v=5b3c335b'; FEATURES.push(itemDiscoveryFeature);
// I378 (#1043): released animals on the Quarter's lot blocks, the same for everyone online (realtime server home_pets.go).
import { quarterPetsMpFeature } from './quarter-pets-mp-feature.js?v=b408dfb4'; FEATURES.push(quarterPetsMpFeature);
// #1257: Glitchmas Crackers pulled between players online, settled by the realtime server (cracker.go).
import { crackerMpFeature } from './cracker-mp-feature.js?v=f86d2d2c'; FEATURES.push(crackerMpFeature);
// The screen rooks of a Rook attack: rooks scratch and peck the screen, the damage heals (RookManager.as; asks rook-attack for rookScreenState).
import { rookScratchFeature } from './rook-scratch-feature.js?v=24d7a06e'; FEATURES.push(rookScratchFeature);
import { chickenScareFeature } from './chicken-scare-feature.js?v=b1fb8337'; FEATURES.push(chickenScareFeature);
import { gameTeleporterFeature } from './game-teleporter-feature.js?v=dafe143a'; FEATURES.push(gameTeleporterFeature);
import { levelUpMpFeature } from './level-up-mp-feature.js?v=22659e6d'; FEATURES.push(levelUpMpFeature);
import { badgeNewsMpFeature } from './badge-news-mp-feature.js?v=286d0ff7'; FEATURES.push(badgeNewsMpFeature); // I820
import { restartNoticeFeature } from './restart-notice-feature.js?v=2b4c2d8a'; FEATURES.push(restartNoticeFeature); // I823
// G982 Pot Luck Day, part A: the chicken costumes (after seasons-feature, whose seasonOn it asks).
import { potLuckFeature } from './pot-luck-feature.js?v=c5b3fe04'; FEATURES.push(potLuckFeature);
import { potLuckFeastFeature } from './pot-luck-feast-feature.js?v=812b6c12'; FEATURES.push(potLuckFeastFeature);
// G1009 Thanksgiving Day's feast: eat-in-place piles of the week's table food (asks pot-luck-feast for its counts).
import { feastDayFeature } from './feast-day-feature.js?v=fd59ceb5'; FEATURES.push(feastDayFeature);
// G1375 Light the Glitchmas Tree: the town tree project on Groddle Forest Junction (runs through street-jobs' projectApi).
import { glitchmasTreeFeature } from './glitchmas-tree-feature.js?v=575b91fe'; FEATURES.push(glitchmasTreeFeature);
// G1375 slice 2: the Glitchmas Tree keepsake in a home (Light up / Lights out, its lights over the night).
import { glitchmasKeepsakeFeature } from './glitchmas-keepsake-feature.js?v=15a3bc26'; FEATURES.push(glitchmasKeepsakeFeature);
// #1173 (ours): Light the fire / Put out the fire on a Fireplace in your own home (js/home-fireplace.js).
import { fireplaceFeature } from './fireplace-feature.js?v=2b644aaf'; FEATURES.push(fireplaceFeature);
import { calendarFeature } from './calendar-feature.js?v=1302f03b'; FEATURES.push(calendarFeature);
// G1195 Happy New Ur: the countdown at the Groddle midnights of December 31, the show and the party street.
import { newUrFeature } from './new-ur-feature.js?v=e9e1410a'; FEATURES.push(newUrFeature);
import { newUrPartyFeature } from './new-ur-party-feature.js?v=09dd38eb'; FEATURES.push(newUrPartyFeature);
import { newUrTableFeature } from './new-ur-table-feature.js?v=621f1396'; FEATURES.push(newUrTableFeature);
import { catFetchFeature } from './cat-fetch-feature.js?v=27963782'; FEATURES.push(catFetchFeature); // I1393: fetch with the giant cat in the Giant Living Room
// Meteor showers and lone shooting stars in the night sky (ours): started from the console, synced by the server.
import { meteorShowerFeature } from './meteor-shower-feature.js?v=5a979b04'; FEATURES.push(meteorShowerFeature);
import { rooftopFeature } from './rooftop-feature.js?v=a00eaa67'; FEATURES.push(rooftopFeature);
// SKY ORB (ours, Austin 2026-12-12): a sun and moon crossing the sky with the clock, for everyone (Settings turns it off).
import { skyOrbFeature } from './sky-orb-feature.js?v=5dcb75a1'; FEATURES.push(skyOrbFeature);
// #949: the Extremely Rare Items Vendor on Haqiq Cedony at night (ours): solo by the clock, online the server's word.
import { rareVendorFeature } from './rare-vendor-feature.js?v=c00631d6'; FEATURES.push(rareVendorFeature);
// I829: online, everybody on the street sees the Rube, Juju Bandit, mail Frog or Smuggler who came to somebody else.
import { streetVisitorsFeature } from './street-visitors-feature.js?v=4320dbd0'; FEATURES.push(streetVisitorsFeature);
// Austin 2026-12-09: the rare vendor's counted rows (99 Imitation Grichmas Yetis): solo per save, online the world's.
import { rareStockFeature } from './rare-stock-feature.js?v=34c45d29'; FEATURES.push(rareStockFeature);
// Lane climblab (ours): the climb lab's wall, rope and panel, only on the lab street (?climblab=).
import { climbLabFeature } from './climb-lab-feature.js?v=23b28ea1'; FEATURES.push(climbLabFeature);
// I699 (ours): the Big Toolbox and its quest, Every Tool in the Box (js/big-toolbox.js).
import { bigToolboxFeature } from './big-toolbox-feature.js?v=721fe89b'; FEATURES.push(bigToolboxFeature);
// A Day's Work: Tiny Speck's unfinished quest of four things in one game day (js/days-work-quest.js).
import { daysWorkFeature } from './days-work-feature.js?v=f2da5db3'; FEATURES.push(daysWorkFeature);
// I787: how many others online have the same crowd quest, and a button that asks in Global Chat (js/crowd-quests.js).
import { crowdQuestsFeature } from './crowd-quests-feature.js?v=95c6f489'; FEATURES.push(crowdQuestsFeature);
// I465, I574 (ours): break a compound down, and cook with what is in the Refrigerator (js/making.js).
import { makingBreakdownFeature } from './making-breakdown-feature.js?v=7ae9705b'; FEATURES.push(makingBreakdownFeature);
import { makingLarderFeature } from './making-larder-feature.js?v=de4a1351'; FEATURES.push(makingLarderFeature);
// I893: your own private names for your homes (js/home-names.js).
import { homeNamesFeature } from './home-names-feature.js?v=f3d83a79'; FEATURES.push(homeNamesFeature);
// I847: how many animals live on your home street, and how many fit (js/home-animals.js).
import { homeAnimalsFeature } from './home-animals-feature.js?v=ba288e65'; FEATURES.push(homeAnimalsFeature);
// I779 (ours): what was just sold to a vendor can be bought back (js/vendor-buyback.js).
import { vendorBuybackFeature } from '../vendor-buyback.js?v=b25eee68'; FEATURES.push(vendorBuybackFeature);
// I870: up to ten favorite streets with a heart on the Map (js/map-hearts.js); after map-routes, whose stops and pin they keep off.
import { mapHeartsFeature } from './map-hearts-feature.js?v=030e41a7'; FEATURES.push(mapHeartsFeature);
import { smallPotionFeature } from './small-potion-feature.js?v=3ad70e19'; FEATURES.push(smallPotionFeature);
import { streetObjectsFeature } from './street-objects-feature.js?v=4bcbc286'; FEATURES.push(streetObjectsFeature);
import { realtimeFeature } from './realtime-feature.js?v=0db61003'; FEATURES.push(realtimeFeature);
import { accountBackupFeature } from './account-backup-feature.js?v=1d8915ce'; FEATURES.push(accountBackupFeature);

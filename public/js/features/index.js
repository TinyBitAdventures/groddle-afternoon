/**
 * Feature registry (see js/feature-host.js). Add a feature by importing it
 * here and appending it to FEATURES; game.js never needs to change.
 * Order matters only for first-answer hooks (enterGate, query, ecologyOverride).
 */

import { questFlagsFeature } from './quest-flags-feature.js?v=17c6ef48';
import { hellFeature } from './hell-feature.js?v=bb37b5bb';
import { resourceNodesFeature } from './resource-nodes-feature.js?v=ca0b372a';
import { questOffersFeature } from './quest-offers-feature.js?v=b44da059';
import { meditationFeature } from './meditation-feature.js?v=65eb4197';
import { teleportationFeature } from './teleportation-feature.js?v=97b4d074';
import { racesFeature } from './races-feature.js?v=26335318';
import { mayhemFeature } from './mayhem-feature.js?v=a48eeedd';
import { crownsFeature } from './crowns-feature.js?v=711c851c';
import { patchesFeature } from './patches-feature.js?v=54e6f960';
import { foxesFeature } from './foxes-feature.js?v=8d4aebe9';
import { heliKittiesFeature } from './heli-kitties-feature.js?v=1c003acf';
import { homesFeature } from './homes-feature.js?v=fa4d9895';
import { rookAttackFeature } from './rook-attack-feature.js?v=79d23bae';
import { streetFurnitureFeature } from './street-furniture-feature.js?v=794bd92b';
import { doorsFeature } from './doors-feature.js?v=1c79b30e';
import { locationEventsFeature } from './location-events-feature.js?v=e11da100';
import { puzzlesFeature } from './puzzles-feature.js?v=bf32d9e5';
import { puzzleScenesFeature } from './puzzle-scenes-feature.js?v=507e0fed';
import { streetJobsFeature } from './street-jobs-feature.js?v=499da479';
import { imaginationFeature } from './imagination-feature.js?v=bdfe1352';
import { supplyFeature } from './supply-feature.js?v=59e4a5d0';
import { giantIconsFeature } from './giant-icons-feature.js?v=89c7695c';
import { rubeFeature } from './rube-feature.js?v=7b367118';
import { unlearningFeature } from './unlearning-feature.js?v=5bb628f0';
import { dropsFeature } from './drops-feature.js?v=6db6da5d';
import { masterGardenFeature } from './master-garden-feature.js?v=22490723';
import { animalHusbandryFeature } from './animal-husbandry-feature.js?v=b1bbff04';
import { questInstancesFeature } from './quest-instances-feature.js?v=a8b3a6bb';
import { partySpacesFeature } from './party-spaces-feature.js?v=29380962';
import { seasonsFeature } from './seasons-feature.js?v=6c8193e4';
import { cameraModeFeature } from './camera-mode-feature.js?v=054f6564';
import { newxpFeature } from './newxp-feature.js?v=a521b284';
import { streetMinimapFeature } from './street-minimap-feature.js?v=28f4bdd0';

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
import { smugglingFeature } from './smuggling-feature.js?v=b3e77786'; FEATURES.push(smugglingFeature);
import { homeTowerFeature } from './home-tower-feature.js?v=2cd4d14b'; FEATURES.push(homeTowerFeature);
import { secretSpotsFeature } from './secret-spots-feature.js?v=c2f8005a'; FEATURES.push(secretSpotsFeature);
import { musicblocksFeature } from './musicblocks-feature.js?v=f5156ce4'; FEATURES.push(musicblocksFeature);
import { shrineHintFeature } from './shrine-hint-feature.js?v=d8f6533e'; FEATURES.push(shrineHintFeature);
import { towerRoomsFeature } from './tower-rooms-feature.js?v=7eef416f'; FEATURES.push(towerRoomsFeature);
import { midTowerFeature } from './mid-tower-feature.js?v=40cc1392'; FEATURES.push(midTowerFeature);
import { treeDeathFeature } from './tree-death-feature.js?v=880bcb6a'; FEATURES.push(treeDeathFeature);
import { enchantedForestFeature } from './enchanted-forest-feature.js?v=aab350ee'; FEATURES.push(enchantedForestFeature);
import { jujuBanditsFeature } from './juju-bandits-feature.js?v=ada98d90'; FEATURES.push(jujuBanditsFeature);
import { craftybotFeature } from './craftybot-feature.js?v=50182f46'; FEATURES.push(craftybotFeature);
import { moodDecayFeature } from './mood-decay-feature.js?v=4812bae1'; FEATURES.push(moodDecayFeature);
import { animalMoodFeature } from './animal-mood-feature.js?v=025fa552'; FEATURES.push(animalMoodFeature);
import { butlerFeature } from './butler-feature.js?v=1149d248'; FEATURES.push(butlerFeature);
import { mailCourierFeature } from './mail-courier-feature.js?v=f90c87a5'; FEATURES.push(mailCourierFeature);
import { pouchFeature } from './elemental-pouch-feature.js?v=9a4dfa43'; FEATURES.push(pouchFeature);
import { bagsFeature } from './bags-feature.js?v=05797bc4'; FEATURES.push(bagsFeature);
import { hiSignsFeature } from './hi-signs-feature.js?v=8f1c3a80'; FEATURES.push(hiSignsFeature);
import { gwendolynRoom23Feature } from './gwendolyn-room-23-feature.js?v=c3619f73'; FEATURES.push(gwendolynRoom23Feature);
import { cubimalRaceFeature } from './cubimal-race-feature.js?v=357f9685'; FEATURES.push(cubimalRaceFeature);
import { symphoniousMaximusFeature } from './symphonious-maximus-feature.js?v=2cca7f95'; FEATURES.push(symphoniousMaximusFeature);
import { hiddenFloorsFeature } from './hidden-floors-feature.js?v=32f6d98c'; FEATURES.push(hiddenFloorsFeature);
// Glitch's Random Hole (items/random_hole.js): touch one and pop out of another on the same street.
import { randomHolesFeature } from './random-holes-feature.js?v=63be27b4'; FEATURES.push(randomHolesFeature);
import { physicsChangersFeature } from './physics-changers-feature.js?v=beab0d35'; FEATURES.push(physicsChangersFeature);
import { vicarsPeakFeature } from './vicars-peak-feature.js?v=cb444319'; FEATURES.push(vicarsPeakFeature);
import { thornfadLettersFeature } from './thornfad-letters-feature.js?v=46cb9c43'; FEATURES.push(thornfadLettersFeature);
import { streetToysFeature } from './street-toys-feature.js?v=5efc1239'; FEATURES.push(streetToysFeature);
import { koulatoJarsFeature } from './koulato-jars-feature.js?v=f4bc0d1c'; FEATURES.push(koulatoJarsFeature);
// #927: a street script's trade with the player (Unnu Slight's dragon eats 80 Broccoli for a Ruby).
import { streetRewardsFeature } from './street-rewards-feature.js?v=893c1bf8'; FEATURES.push(streetRewardsFeature);
import { rebuiltRoomsFeature } from './rebuilt-rooms-feature.js?v=89dc2948'; FEATURES.push(rebuiltRoomsFeature);
import { quarterFeature } from './quarter-feature.js?v=1bef7791'; FEATURES.push(quarterFeature);
import { treehouseFeature } from './treehouse-feature.js?v=fded4610'; FEATURES.push(treehouseFeature);
// Lane treehome1206: the Groddle Gazette, today's copy on one street, needed to buy a treehouse.
import { gazetteFeature } from './gazette-feature.js?v=88214dc0'; FEATURES.push(gazetteFeature);
import { deadEndsFeature } from './dead-ends-feature.js?v=1a1bddf0'; FEATURES.push(deadEndsFeature);
import { interrogationRoomFeature } from './interrogation-room-feature.js?v=79a4ffd4'; FEATURES.push(interrogationRoomFeature);
import { birthdayPartyFeature } from './birthday-party-feature.js?v=9b0d6ae2'; FEATURES.push(birthdayPartyFeature);
import { towerFloorsFeature } from './tower-floors-feature.js?v=02d0eac1'; FEATURES.push(towerFloorsFeature);
import { subwayFeature } from './subway-feature.js?v=4f2e5e35'; FEATURES.push(subwayFeature);
import { vendorNpcsFeature } from './vendor-npcs-feature.js?v=4617f230'; FEATURES.push(vendorNpcsFeature);
import { powdersFeature } from './powders-feature.js?v=e2eb43f0'; FEATURES.push(powdersFeature);
import { itemVerbsFeature } from './item-verbs-feature.js?v=4e6c8cbf'; FEATURES.push(itemVerbsFeature);
import { artifactsFeature } from './artifacts-feature.js?v=2abd7a54'; FEATURES.push(artifactsFeature);
import { doorDrinkFeature } from './door-drink-feature.js?v=ad90b8f9'; FEATURES.push(doorDrinkFeature);
import { buffTriggersFeature } from './buff-triggers-feature.js?v=6524f0d0'; FEATURES.push(buffTriggersFeature);
import { snoConesFeature } from './sno-cones-feature.js?v=4813e3c6'; FEATURES.push(snoConesFeature);
import { bureaucraticHallsFeature } from './bureaucratic-halls-feature.js?v=c7ac191c'; FEATURES.push(bureaucraticHallsFeature);
import { potionsFeature } from './potions-feature.js?v=f22e94e1'; FEATURES.push(potionsFeature);
import { purpleJourneyFeature } from './purple-journey-feature.js?v=025e39c8'; FEATURES.push(purpleJourneyFeature);
import { smallItemsFeature } from './small-items-feature.js?v=b794b00d'; FEATURES.push(smallItemsFeature);
import { crabsFeature } from './crabs-feature.js?v=1ad43020'; FEATURES.push(crabsFeature);
// G1245 (#661, ours): the Vine Radio on a home street, its Choose music sheet and its music.
import { radioFeature } from './vine-radio-feature.js?v=82dc78a8'; FEATURES.push(radioFeature);
import { fireDragonFeature } from './fire-dragon-feature.js?v=07202662'; FEATURES.push(fireDragonFeature);
import { hellBarFeature } from './hell-bar-feature.js?v=ba282da6'; FEATURES.push(hellBarFeature);
import { machineRoomsFeature } from './machine-rooms-feature.js?v=119a4f60'; FEATURES.push(machineRoomsFeature);
import { gardenGuanoFeature } from './garden-guano-feature.js?v=7f4908c4'; FEATURES.push(gardenGuanoFeature);
import { worldDropFeature } from './world-drop-feature.js?v=25bec0f8'; FEATURES.push(worldDropFeature);
import { gardenNoticesFeature } from './garden-notices-feature.js?v=f4106354'; FEATURES.push(gardenNoticesFeature);
import { soloFeatsFeature } from './solo-feats-feature.js?v=aa39ec7b'; FEATURES.push(soloFeatsFeature);
import { slashCommandsFeature } from './slash-commands-feature.js?v=4ffe0969'; FEATURES.push(slashCommandsFeature);
import { hellTicketsFeature } from './hell-tickets-feature.js?v=4d34b506'; FEATURES.push(hellTicketsFeature);
// Drinks on Naraka's high ledges (ours from footage, #965): a Spicy Grog in Panka Surazu, an Earthshaker in Mada Tamaha.
import { narakaDrinksFeature } from './naraka-drinks-feature.js?v=4e97d669'; FEATURES.push(narakaDrinksFeature);
import { packTreeVerbsFeature } from './pack-tree-verbs-feature.js?v=8da63323'; FEATURES.push(packTreeVerbsFeature);
import { packToolVerbsFeature } from './pack-tool-verbs-feature.js?v=9d9597b8'; FEATURES.push(packToolVerbsFeature);
import { streetSpiritsFeature } from './street-spirits-feature.js?v=344366d7'; FEATURES.push(streetSpiritsFeature);
import { mapRoutesFeature } from './map-routes-feature.js?v=f69ad626'; FEATURES.push(mapRoutesFeature);
import { swfFeature } from './swf-feature.js?v=baa12f11'; FEATURES.push(swfFeature);
import { machineArtFeature } from './machine-art-feature.js?v=f63f456b'; FEATURES.push(machineArtFeature);
import { conversationsFeature } from './conversations-feature.js?v=9bedd1c1'; FEATURES.push(conversationsFeature);
import { quoinShardsFeature } from './quoin-shards-feature.js?v=918b751e'; FEATURES.push(quoinShardsFeature);
import { helpMineFeature } from './help-mine-feature.js?v=63d05a78'; FEATURES.push(helpMineFeature);
import { familiarDialogFeature } from './familiar-dialog-feature.js?v=91eb3421'; FEATURES.push(familiarDialogFeature);
import { spiritLonelinessFeature } from './spirit-loneliness-feature.js?v=e443fd09'; FEATURES.push(spiritLonelinessFeature);
import { funpickleFeature } from './funpickle-feature.js?v=2ab3ea24'; FEATURES.push(funpickleFeature);
import { qurazyFeature } from './qurazy-feature.js?v=9c7f16c2'; FEATURES.push(qurazyFeature);
import { energyDecayFeature } from './energy-decay-feature.js?v=74c90f29'; FEATURES.push(energyDecayFeature);
import { partyFeature } from './party-feature.js?v=6cc0bbc7'; FEATURES.push(partyFeature);
import { sharedQuoinsFeature } from './shared-quoins-feature.js?v=ec5b0ffb'; FEATURES.push(sharedQuoinsFeature);
import { tradeFeature } from './trade-feature.js?v=d05ef0ab'; FEATURES.push(tradeFeature);
import { ledgerFeature } from './ledger-feature.js?v=9390568d'; FEATURES.push(ledgerFeature);
import { vendorFinderFeature } from './vendor-finder-feature.js?v=ec251594'; FEATURES.push(vendorFinderFeature);
import { buddiesFeature } from './buddies-feature.js?v=5972f8c9'; FEATURES.push(buddiesFeature);
import { profilesFeature } from './profiles-feature.js?v=15d74b84'; FEATURES.push(profilesFeature);
import { neighboursMpFeature } from './neighbours-mp-feature.js?v=4a31b3b1'; FEATURES.push(neighboursMpFeature);
import { questsMpFeature } from './quests-mp-feature.js?v=13fd928c'; FEATURES.push(questsMpFeature);
import { peatQuestMpFeature } from './peat-quest-mp-feature.js?v=50e2191a'; FEATURES.push(peatQuestMpFeature);
import { groupsFeature } from './groups-feature.js?v=f7e3c9a6'; FEATURES.push(groupsFeature);
import { giftsFeature } from './gifts-feature.js?v=aa80a9c3'; FEATURES.push(giftsFeature);
import { auctionsFeature } from './auctions-feature.js?v=ecb3cc0d'; FEATURES.push(auctionsFeature);
import { playerMailFeature } from './player-mail-feature.js?v=3a7684c6'; FEATURES.push(playerMailFeature);
import { followMpFeature } from './follow-mp-feature.js?v=57bda95a'; FEATURES.push(followMpFeature);
import { summonMpFeature } from './summon-mp-feature.js?v=13e90f44'; FEATURES.push(summonMpFeature);
import { greetersFeature } from './greeters-feature.js?v=c7aecec1'; FEATURES.push(greetersFeature);
import { hogHaulMpFeature } from './hog-haul-mp-feature.js?v=c1a7fbb9'; FEATURES.push(hogHaulMpFeature);
import { dropsMpFeature } from './drops-mp-feature.js?v=bdd186f7'; FEATURES.push(dropsMpFeature);
import { gravesMpFeature } from './graves-mp-feature.js?v=d4074018'; FEATURES.push(gravesMpFeature);
import { doorKeysFeature } from './door-keys-feature.js?v=c4bed7a6'; FEATURES.push(doorKeysFeature);
import { spiceStacksFeature } from './spice-stacks-feature.js?v=e808a8a3'; FEATURES.push(spiceStacksFeature);
import { boardsMpFeature } from './boards-mp-feature.js?v=87766200'; FEATURES.push(boardsMpFeature);
import { bugReportFeature } from './bug-report-feature.js?v=09156100'; FEATURES.push(bugReportFeature);
import { playerVerbsMpFeature } from './player-verbs-mp-feature.js?v=1ed04de2'; FEATURES.push(playerVerbsMpFeature);
import { snapsFeature } from './snaps-feature.js?v=212e0be9'; FEATURES.push(snapsFeature);
import { homeStreetMpFeature } from './home-street-mp-feature.js?v=d9686136'; FEATURES.push(homeStreetMpFeature);
import { swoonerfliesFeature } from './swoonerflies-feature.js?v=1ab37592'; FEATURES.push(swoonerfliesFeature);
import { homePoolMpFeature } from './home-pool-mp-feature.js?v=eda3419c'; FEATURES.push(homePoolMpFeature);
import { yardVerbsMpFeature } from './yard-verbs-mp-feature.js?v=2d90632e'; FEATURES.push(yardVerbsMpFeature);
import { homeMachinesFeature } from './home-machines-feature.js?v=ecaefb9b'; FEATURES.push(homeMachinesFeature);
import { homeStorageFeature } from './home-storage-feature.js?v=79b5fc16'; FEATURES.push(homeStorageFeature);
import { snapFrameFeature } from './snap-frame-feature.js?v=ce3acf0f'; FEATURES.push(snapFrameFeature);
import { trophyInfoFeature } from './trophy-info-feature.js?v=d45c5881'; FEATURES.push(trophyInfoFeature);
import { homeLiveFeature } from './home-live-feature.js?v=2e169d7d'; FEATURES.push(homeLiveFeature);
import { findSellersFeature } from './find-sellers-feature.js?v=b87f9aee'; FEATURES.push(findSellersFeature);
import { questVerbsFeature } from './quest-verbs-feature.js?v=b881e5cb'; FEATURES.push(questVerbsFeature);
import { itemVerbsMoreFeature } from './item-verbs-more-feature.js?v=72f85728'; FEATURES.push(itemVerbsMoreFeature);
import { yourLooksFeature } from './your-looks-feature.js?v=69433b99'; FEATURES.push(yourLooksFeature);
import { questPinsFeature } from './quest-pins-feature.js?v=0e07d9a1'; FEATURES.push(questPinsFeature);
import { zoneEffectsFeature } from './zone-effects-feature.js?v=0fcfe117'; FEATURES.push(zoneEffectsFeature);
import { updateReadyFeature } from './update-ready-feature.js?v=c0345ec4'; FEATURES.push(updateReadyFeature);
import { butlerImFeature } from './butler-im-feature.js?v=3e9c3a41'; FEATURES.push(butlerImFeature);
import { playerImFeature } from './player-im-feature.js?v=86763b58'; FEATURES.push(playerImFeature);
import { chatReactionsFeature } from './chat-reactions-feature.js?v=e80233f8'; FEATURES.push(chatReactionsFeature);
import { chatThreadsFeature } from './chat-threads-feature.js?v=5785f1c8'; FEATURES.push(chatThreadsFeature);
import { presenceMpFeature } from './presence-mp-feature.js?v=21272297'; FEATURES.push(presenceMpFeature);
import { communityMpFeature } from './community-mp-feature.js?v=edee629d'; FEATURES.push(communityMpFeature);
import { questPlateFeature } from './quest-plate-feature.js?v=40759c57'; FEATURES.push(questPlateFeature);
import { aggressiveHoeingFeature } from './aggressive-hoeing-feature.js?v=2588685c'; FEATURES.push(aggressiveHoeingFeature);
import { partyScrapingFeature } from './party-scraping-feature.js?v=2fc765db'; FEATURES.push(partyScrapingFeature);
import { gardenGnomeFeature } from './garden-gnome-feature.js?v=54470633'; FEATURES.push(gardenGnomeFeature);
// The staff pet cat (ours, Austin 2026-12-06): an administrator's Heli Kitty on their home street, online only.
import { petCatFeature } from './pet-cat-feature.js?v=6972e5c6'; FEATURES.push(petCatFeature);
import { collectionTrophiesFeature } from './collection-trophies-feature.js?v=696dafc2'; FEATURES.push(collectionTrophiesFeature);
import { recipeMemoryFeature } from './recipe-memory-feature.js?v=cad8fd9f'; FEATURES.push(recipeMemoryFeature);
import { compoundDiscoveryFeature } from './compound-discovery-feature.js?v=68938e09'; FEATURES.push(compoundDiscoveryFeature);
import { sharedGardensFeature } from './shared-gardens-feature.js?v=7956017c'; FEATURES.push(sharedGardensFeature);
import { sharedPatchesFeature } from './shared-patches-feature.js?v=04eb6b1a'; FEATURES.push(sharedPatchesFeature);
import { cubimalBattleFeature } from './cubimal-battle-feature.js?v=e0f2a002'; FEATURES.push(cubimalBattleFeature);
import { chatPurgeFeature } from './chat-purge-feature.js?v=cb6c250d'; FEATURES.push(chatPurgeFeature);
import { streetFixesFeature } from './street-fixes-feature.js?v=06e9f5a2'; FEATURES.push(streetFixesFeature);
import { skillBubblesFeature } from './skill-bubbles-feature.js?v=493431de'; FEATURES.push(skillBubblesFeature);
// G947 (M3): crews on a home street (help mine, help dig); answers help-mine-feature's queries there.
import { homeCrewMpFeature } from './home-crew-mp-feature.js?v=cfc0f1f8'; FEATURES.push(homeCrewMpFeature);
// TODAYCARD: the start card's Today panel and nudge for a returning player (asks solo-feats for startCardFeat).
import { startTodayFeature } from './start-today-feature.js?v=2cab6a69'; FEATURES.push(startTodayFeature);
// G1312: a finished Group Hall's street, members only, entered from its lot (street-jobs-feature).
import { groupHallStreetFeature } from './group-hall-street-feature.js?v=75f264e2'; FEATURES.push(groupHallStreetFeature);
// Austin 2026-12-02: the hall work stays off for players until released (js/group-hall-lot.js HALL_FEATURES).
import { hallGatedFeature } from '../group-hall-lot.js?v=404a4c1d';
// Lane hallsocial1203: a group hall's room to decorate together, its cabinet, its members' shop, the open house and Go to my hall (ours).
import { groupHallSocialFeature } from './group-hall-social-feature.js?v=8210acd7'; FEATURES.push(hallGatedFeature(groupHallSocialFeature));
// Lane hallbooks1203 (ours): Books bound from notes, and a Group Hall's Bookcase and charter wall.
import { hallBooksFeature } from './hall-books-feature.js?v=3bd43246'; FEATURES.push(hallGatedFeature(hallBooksFeature));
// Lane hallgoals (ours): a group hall's weekly Giant's Request board and its mystery seed (off unless the goals are on too).
import { hallGoalsFeature } from './hall-goals-feature.js?v=8d9d7717'; FEATURES.push(hallGatedFeature(hallGoalsFeature));
// Lane hallident (ours): a group's bank and vault, the hall's shared hopper, the crest and the ID card (stage 3, off by default).
import { hallExtrasFeature } from './hall-extras-feature.js?v=3bd5b3e7'; FEATURES.push(hallGatedFeature(hallExtrasFeature));
// Lane hallshrine (stage 2A, ours): a group hall's shrine to the Giant its members vote for, group favor and its perks.
import { groupHallShrineFeature } from './group-hall-shrine-feature.js?v=8cc3bbed'; FEATURES.push(hallGatedFeature(groupHallShrineFeature));
// Community maps (phase A): a player's own map plays sealed (its own streets only), no quests, no Rook.
import { communityMapFeature } from './community-map-feature.js?v=6713dc8a'; FEATURES.push(communityMapFeature);
// G683: the Moving Box (ready: nothing packs one yet), shown and unpacked in your house.
import { movingBoxFeature } from './moving-box-feature.js?v=b1a26718'; FEATURES.push(movingBoxFeature);
// Links to items and places in chat (Create Link for Chat: the pack card, the Map's street menu).
import { chatGameLinksFeature } from './chat-game-links-feature.js?v=f22ad5e6'; FEATURES.push(chatGameLinksFeature);
// The Giant's Gut lets you out with a BURP (location.js 289-299).
import { gutBurpFeature } from './gut-burp-feature.js?v=b1c2944a'; FEATURES.push(gutBurpFeature);
// The New Day screen's look back at yesterday (inc_daily_history.js): the day's record, kept in the save.
import { dailyHistoryFeature } from './daily-history-feature.js?v=21acde5e'; FEATURES.push(dailyHistoryFeature);
// Tend-verb bubbles (AIVManager.as): Feed, Pet, Water... over the animal or tree the mouse is on.
import { tendBubblesFeature } from './tend-bubbles-feature.js?v=7798e4cb'; FEATURES.push(tendBubblesFeature);
// #854: Jump off the balcony of an apartment, onto its tower's street (ours).
import { balconyJumpFeature } from './balcony-jump-feature.js?v=80814745'; FEATURES.push(balconyJumpFeature);
// R64: Glitch's pickup rules for notes on a greeting street, the Cup of Water, the Faded Heart and the Conch.
import { groundRulesFeature } from './ground-rules-feature.js?v=9dbaca0b'; FEATURES.push(groundRulesFeature);
// #861: "You discover a useful new item!": the first of a class in the pack (items_added 602-629).
import { itemDiscoveryFeature } from './item-discovery-feature.js?v=a31d6e2d'; FEATURES.push(itemDiscoveryFeature);
// I378 (#1043): released animals on the Quarter's lot blocks, the same for everyone online (realtime server home_pets.go).
import { quarterPetsMpFeature } from './quarter-pets-mp-feature.js?v=aaefa37c'; FEATURES.push(quarterPetsMpFeature);
// The screen rooks of a Rook attack: rooks scratch and peck the screen, the damage heals (RookManager.as; asks rook-attack for rookScreenState).
import { rookScratchFeature } from './rook-scratch-feature.js?v=48e48cb7'; FEATURES.push(rookScratchFeature);
import { chickenScareFeature } from './chicken-scare-feature.js?v=c0b47266'; FEATURES.push(chickenScareFeature);
import { gameTeleporterFeature } from './game-teleporter-feature.js?v=6afb278d'; FEATURES.push(gameTeleporterFeature);
import { levelUpMpFeature } from './level-up-mp-feature.js?v=22659e6d'; FEATURES.push(levelUpMpFeature);
// G982 Pot Luck Day, part A: the chicken costumes (after seasons-feature, whose seasonOn it asks).
import { potLuckFeature } from './pot-luck-feature.js?v=b47888f8'; FEATURES.push(potLuckFeature);
import { potLuckFeastFeature } from './pot-luck-feast-feature.js?v=45ed7b86'; FEATURES.push(potLuckFeastFeature);
// G1009 Thanksgiving Day's feast: eat-in-place piles of the week's table food (asks pot-luck-feast for its counts).
import { feastDayFeature } from './feast-day-feature.js?v=31c799b5'; FEATURES.push(feastDayFeature);
// G1375 Light the Glitchmas Tree: the town tree project on Groddle Forest Junction (runs through street-jobs' projectApi).
import { glitchmasTreeFeature } from './glitchmas-tree-feature.js?v=8efb2f65'; FEATURES.push(glitchmasTreeFeature);
// G1375 slice 2: the Glitchmas Tree keepsake in a home (Light up / Lights out, its lights over the night).
import { glitchmasKeepsakeFeature } from './glitchmas-keepsake-feature.js?v=fa530fa4'; FEATURES.push(glitchmasKeepsakeFeature);
import { calendarFeature } from './calendar-feature.js?v=953791fe'; FEATURES.push(calendarFeature);
// G1195 Happy New Ur: the countdown at the Groddle midnights of December 31, the show and the party street.
import { newUrFeature } from './new-ur-feature.js?v=5b7a8cc6'; FEATURES.push(newUrFeature);
import { newUrPartyFeature } from './new-ur-party-feature.js?v=ae09c7c9'; FEATURES.push(newUrPartyFeature);
// Meteor showers and lone shooting stars in the night sky (ours): started from the console, synced by the server.
import { meteorShowerFeature } from './meteor-shower-feature.js?v=b82afd7f'; FEATURES.push(meteorShowerFeature);
import { rooftopFeature } from './rooftop-feature.js?v=d8c56c26'; FEATURES.push(rooftopFeature);
// #949: the Extremely Rare Items Vendor on Haqiq Cedony at night (ours): solo by the clock, online the server's word.
import { rareVendorFeature } from './rare-vendor-feature.js?v=036a8809'; FEATURES.push(rareVendorFeature);
import { streetObjectsFeature } from './street-objects-feature.js?v=0ccad75e'; FEATURES.push(streetObjectsFeature);
import { realtimeFeature } from './realtime-feature.js?v=077f01e2'; FEATURES.push(realtimeFeature);
import { accountBackupFeature } from './account-backup-feature.js?v=367c2f9a'; FEATURES.push(accountBackupFeature);

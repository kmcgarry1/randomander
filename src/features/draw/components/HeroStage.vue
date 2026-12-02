<script setup lang="ts">
import { computed, type PropType } from "vue";
import { SparklesIcon } from "@heroicons/vue/24/outline";
import type { PriceProvider, ScryfallCard } from "../../../lib/scryfall";
import { getTypeLine, isBackgroundCard } from "../../../lib/scryfall";
import { type Mode } from "../../../stores/randomander";
import ExternalLinkHint from "../../../components/ExternalLinkHint.vue";
import ManaIdentity from "../../../components/mtg/ManaIdentity.vue";
import CardPriceBadge from "./CardPriceBadge.vue";
import CardTextDisclosure from "./CardTextDisclosure.vue";
import PrestigeCard from "./PrestigeCard.vue";

import ThemeResultView from "./ThemeResult.vue";
import type { ThemeResult } from "../../../stores/themeGenerator";
const emit = defineEmits<{ 'generate-theme': [] }>();
const props = defineProps({
  themeAvailable: { type: Boolean, default: false },
  themeResult: { type: Object as PropType<ThemeResult>, default: undefined },
  heroCardName: { type: String, default: "" },
  heroCards: { type: Array as PropType<ScryfallCard[]>, required: true },
  heroScryfallUrl: { type: String, default: "" },
  heroEdhrecUrl: { type: String, default: "" },
  showLinks: { type: Boolean, default: true },
  priceProvider: {
    type: String as PropType<PriceProvider>,
    default: "cardmarket",
  },
  mode: { type: String as PropType<Mode>, required: true },
  revealActive: { type: Boolean, default: false },
  revealComplete: { type: Boolean, default: false },
  revealDurationMs: { type: Number, default: 2400 },
});

const desiredCount = computed(() => {
  if (props.mode === "partner") return 2;
  if (props.mode === "spark") return 3;
  return Math.min(Math.max(props.heroCards.length, 1), 2);
});

const displayCards = computed(() => props.heroCards.slice(0, desiredCount.value));
const layoutVariant = computed(() => {
  if (desiredCount.value === 1) return "single";
  if (desiredCount.value === 2) return "dual";
  return "trio";
});

const eyebrow = computed(() => {
  if (props.mode === "partner") return "Partner pair";
  if (props.mode === "spark") return "Three-card spark";
  return "Command zone";
});

const placeholderTitle = computed(() => {
  if (props.mode === "partner") return "Find a partner pair";
  if (props.mode === "spark") return "Draw three cards";
  return "Draw a commander";
});

const listClasses = computed(() => layoutVariant.value === "single" ? "flex justify-center" : "grid grid-cols-1 items-start justify-items-center gap-6 sm:grid-cols-2 xl:grid-cols-3");

const edhrecLinkText = computed(() => {
  if (props.heroCards.length === 2) return "EDHREC pair";
  if (isBackgroundCard(props.heroCards[0])) return "EDHREC card";
  return "EDHREC commander";
});
</script>

<template>
  <div data-export-group :data-export-title="eyebrow" class="mx-auto max-w-4xl px-1 py-3 text-center sm:px-4 sm:py-5">
    <p class="m3-label">{{ eyebrow }}</p>

    <div v-if="displayCards.length" class="mt-4 sm:mt-6">
      <div class="mb-6" :class="{ invisible: !revealComplete }" :aria-hidden="!revealComplete" :inert="!revealComplete">
        <h2
          data-result-heading
          tabindex="-1"
          class="break-words text-[clamp(1.9rem,5vw,3rem)] leading-[1.04] tracking-normal [overflow-wrap:anywhere]"
        >
          {{ heroCardName }}
        </h2>
      </div>
      <div
        :class="listClasses"
        role="list"
        :aria-label="displayCards.length === 1 ? 'Commander card' : 'Commander cards'"
      >
        <article
          v-for="(card, index) in displayCards"
          :key="card.id"
          class="min-w-0 w-full max-w-xs"
          role="listitem"
        >
          <div class="space-y-3 text-left" :class="{ invisible: !revealComplete }" :aria-hidden="!revealComplete" :inert="!revealComplete">
            <h3 v-if="displayCards.length > 1" class="break-words text-lg font-semibold [overflow-wrap:anywhere]">{{ card.name }}</h3>
            <div class="flex flex-wrap items-center gap-2 text-sm text-[var(--md-sys-color-on-surface-variant)]">
              <ManaIdentity :colors="card.color_identity ?? []" compact />
              <span class="break-words [overflow-wrap:anywhere]">{{ getTypeLine(card) }}</span>
              <CardPriceBadge :card="card" :provider="priceProvider" :show-link="showLinks" />
            </div>
          </div>
          <div class="mt-4">
            <PrestigeCard
              :card="card"
              :revealing="revealActive"
              :concealed="!revealComplete"
              :index="index"
              :total="displayCards.length"
              :total-duration-ms="revealDurationMs"
            />
          </div>
          <div class="mt-4 min-h-11" :class="{ invisible: !revealComplete }" :aria-hidden="!revealComplete" :inert="!revealComplete">
            <CardTextDisclosure v-if="revealComplete" :key="card.id" :card="card" />
          </div>
        </article>
      </div>

      <div class="mx-auto mt-6 max-w-2xl sm:mt-8" aria-live="polite">
        <div :class="{ invisible: !revealComplete }" :aria-hidden="!revealComplete" :inert="!revealComplete">


          <div v-if="showLinks" class="mt-5 flex flex-wrap justify-center gap-2">
            <a
              v-if="heroScryfallUrl"
              :href="heroScryfallUrl"
              target="_blank"
              rel="noreferrer"
              class="m3-button m3-button--text"
            >
              Scryfall
              <ExternalLinkHint />
            </a>
            <a
              v-if="heroEdhrecUrl"
              :href="heroEdhrecUrl"
              target="_blank"
              rel="noreferrer"
              class="m3-button m3-button--text"
            >
              {{ edhrecLinkText }}
              <ExternalLinkHint />
            </a>
            <span
              v-else
              class="m3-button m3-button--text opacity-70"
              aria-disabled="true"
            >
              {{ edhrecLinkText }} unavailable
            </span>
          </div>
        </div>
      </div>
    </div>

    <div v-else class="mx-auto mt-4 max-w-3xl px-4 py-8 sm:mt-6 sm:px-6 sm:py-12">
      <span
        class="mx-auto grid h-20 w-16 place-items-center border-2 border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-primary)]"
        aria-hidden="true"
      >
        <SparklesIcon class="h-8 w-8" />
      </span>
      <h2 class="mt-5 text-2xl font-bold">{{ placeholderTitle }}</h2>
      <p class="mx-auto mt-2 max-w-xl text-base leading-6 text-[var(--md-sys-color-on-surface-variant)]">
        Pick the kind of idea you want, then use Randomize to draw it.
      </p>

    </div>
    <div v-if="displayCards.length" class="mt-4 min-h-11" :class="{ invisible: !revealComplete }" :aria-hidden="!revealComplete" :inert="!revealComplete">
      <button v-if="themeAvailable" type="button" class="m3-button m3-button--tonal" @click="emit('generate-theme')">Generate random theme</button>
      <ThemeResultView :result="themeResult" :show-links="showLinks" />
    </div>
  </div>
</template>

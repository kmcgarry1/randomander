<script setup lang="ts">
import { computed, type PropType } from "vue";
import { SparklesIcon } from "@heroicons/vue/24/outline";
import type { PriceProvider, ScryfallCard } from "../../../lib/scryfall";
import { getTypeLine, isBackgroundCard } from "../../../lib/scryfall";
import { modes, type Mode } from "../../../stores/randomander";
import ExternalLinkHint from "../../../components/ExternalLinkHint.vue";
import ManaIdentity from "../../../components/mtg/ManaIdentity.vue";
import CardPriceBadge from "./CardPriceBadge.vue";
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
  if (props.mode === "partner") return "PARTNER PAIR";
  if (props.mode === "spark") return "THREE-CARD SPARK";
  return "COMMAND ZONE";
});

const placeholderTitle = computed(() => {
  if (props.mode === "partner") return "Find a partner pair";
  if (props.mode === "spark") return "Draw three cards";
  return "Draw a commander";
});

const listClasses = computed(() => {
  if (layoutVariant.value === "single") return "flex justify-center";
  if (layoutVariant.value === "dual") {
    return "flex flex-wrap items-end justify-center gap-3 sm:gap-5";
  }
  return "grid grid-cols-3 items-end justify-center gap-2 sm:gap-4";
});

const cardFrameClass = (index: number) => {
  if (layoutVariant.value === "single") {
    return "min-w-0 w-full max-w-[17rem] sm:max-w-[20rem]";
  }
  if (layoutVariant.value === "dual") {
    return index === 0
      ? "min-w-0 w-full max-w-[9.6rem] sm:max-w-[14rem] lg:max-w-[15rem] sm:translate-y-3 sm:-rotate-2"
      : "min-w-0 w-full max-w-[9.6rem] sm:max-w-[14rem] lg:max-w-[15rem] sm:rotate-2";
  }
  return index === 1
    ? "relative z-10 min-w-0 w-full max-w-[12rem] sm:max-w-[14rem]"
    : "min-w-0 w-full max-w-[10rem] translate-y-2 sm:max-w-[12rem] sm:translate-y-5";
};

const edhrecLinkText = computed(() => {
  if (props.heroCards.length === 2) return "EDHREC pair";
  if (isBackgroundCard(props.heroCards[0])) return "EDHREC card";
  return "EDHREC commander";
});
</script>

<template>
  <div class="mx-auto max-w-4xl px-1 py-3 text-center sm:px-4 sm:py-5">
    <p class="m3-label">{{ eyebrow }}</p>

    <div v-if="displayCards.length" class="mt-4 sm:mt-6">
      <div
        :class="listClasses"
        role="list"
        :aria-label="displayCards.length === 1 ? 'Commander card' : 'Commander cards'"
      >
        <article
          v-for="(card, index) in displayCards"
          :key="card.id"
          :class="cardFrameClass(index)"
          role="listitem"
        >
          <PrestigeCard
            :card="card"
            :revealing="revealActive"
            :concealed="!revealComplete"
            :index="index"
            :total="displayCards.length"
            :total-duration-ms="revealDurationMs"
          />
        </article>
      </div>

      <div class="mx-auto mt-6 max-w-2xl sm:mt-8" aria-live="polite">
        <template v-if="revealComplete">
          <h2
            data-result-heading
            tabindex="-1"
            class="break-words text-[clamp(1.9rem,5vw,3rem)] leading-[1.04] tracking-normal [overflow-wrap:anywhere]"
          >
            {{ heroCardName }}
          </h2>

          <div class="mt-4 flex flex-wrap items-start justify-center gap-x-4 gap-y-3">
            <div
              v-for="card in displayCards"
              :key="`${card.id}-identity`"
              class="flex min-w-0 max-w-full flex-wrap items-center justify-center gap-2 text-sm text-[var(--md-sys-color-on-surface-variant)]"
            >
              <ManaIdentity :colors="card.color_identity ?? []" compact />
              <span class="max-w-xs break-words text-left [overflow-wrap:anywhere]">
                {{ getTypeLine(card) }}
              </span>
              <CardPriceBadge
                :card="card"
                :provider="priceProvider"
                :show-link="showLinks"
              />
            </div>
          </div>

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
        </template>
        <template v-else>
          <p class="text-2xl font-bold">
            {{ revealActive ? "The cards are turning..." : "Preparing your pull..." }}
          </p>
        </template>
      </div>
    </div>

    <div v-else class="mx-auto mt-4 max-w-3xl border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-low)] px-4 py-8 sm:mt-6 sm:px-6 sm:py-12">
      <span
        class="mx-auto grid h-20 w-16 place-items-center border-2 border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-primary)]"
        aria-hidden="true"
      >
        <SparklesIcon class="h-8 w-8" />
      </span>
      <h2 class="mt-5 text-2xl font-bold">{{ placeholderTitle }}</h2>
      <p class="mx-auto mt-2 max-w-xl text-sm leading-6 text-[var(--md-sys-color-on-surface-variant)]">
        Pick the kind of idea you want, then use Randomize to draw it.
      </p>
      <ul
        class="mx-auto mt-5 grid max-w-2xl gap-2 text-left sm:grid-cols-3"
        aria-label="Draw mode guide"
      >
        <li
          v-for="option in modes"
          :key="option.id"
          class="min-w-0 rounded-2xl bg-[var(--md-sys-color-surface-container-high)] p-3"
        >
          <span class="block break-words text-sm font-bold">
            {{ option.label }}
          </span>
          <span
            class="mt-1 block break-words text-xs leading-5 text-[var(--md-sys-color-on-surface)]"
          >
            {{ option.description }}
          </span>
        </li>
      </ul>
    </div>
    <div v-if="revealComplete" class="mt-4">
      <button v-if="themeAvailable" type="button" class="m3-button m3-button--tonal" @click="emit('generate-theme')">Generate random theme</button>
      <ThemeResultView :result="themeResult" :show-links="showLinks" />
    </div>
  </div>
</template>

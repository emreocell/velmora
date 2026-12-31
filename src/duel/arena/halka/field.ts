/** Halka Tepesi: dümdüz, engelsiz taş halka. */
import type { Field } from '../fields';
import { across, beside } from '../spots';

export const HALKA: Field = { id: 'halka', radius: 18, ceiling: 13, breath: 7, hour: 17.5, spawn: across(8), meet: beside(0, -1.5), heightAt: () => 0, solids: [] };

import React, { useEffect, useMemo, useState } from 'react';
import { Player, PositionGroup } from '../types';
import { ArrowLeftRight, Sparkles, Wand2 } from 'lucide-react';

interface FormationSlot {
  slotId: string;
  label: string;
  group: PositionGroup;
  x: number; // percentage 0..100
  y: number; // percentage 0..100 (top=0 attacking, bottom=100 GK)
}

interface FormationDef {
  id: string;
  name: string;
  slots: FormationSlot[];
}

const FORMATIONS: FormationDef[] = [
  {
    id: '4-3-3',
    name: '4-3-3 (Flat)',
    slots: [
      { slotId: 'xi-0', label: 'LW', group: 'FWD', x: 18, y: 15 },
      { slotId: 'xi-1', label: 'ST', group: 'FWD', x: 50, y: 11 },
      { slotId: 'xi-2', label: 'RW', group: 'FWD', x: 82, y: 15 },
      { slotId: 'xi-3', label: 'CM', group: 'MID', x: 24, y: 41 },
      { slotId: 'xi-4', label: 'CM', group: 'MID', x: 50, y: 46 },
      { slotId: 'xi-5', label: 'CM', group: 'MID', x: 76, y: 41 },
      { slotId: 'xi-6', label: 'LB', group: 'DEF', x: 13, y: 69 },
      { slotId: 'xi-7', label: 'CB', group: 'DEF', x: 37, y: 73 },
      { slotId: 'xi-8', label: 'CB', group: 'DEF', x: 63, y: 73 },
      { slotId: 'xi-9', label: 'RB', group: 'DEF', x: 87, y: 69 },
      { slotId: 'xi-10', label: 'GK', group: 'GK', x: 50, y: 90 },
    ],
  },
  {
    id: '4-3-3-atk',
    name: '4-3-3 (Attack)',
    slots: [
      { slotId: 'xi-0', label: 'LW', group: 'FWD', x: 18, y: 15 },
      { slotId: 'xi-1', label: 'ST', group: 'FWD', x: 50, y: 11 },
      { slotId: 'xi-2', label: 'RW', group: 'FWD', x: 82, y: 15 },
      { slotId: 'xi-3', label: 'CAM', group: 'MID', x: 50, y: 33 },
      { slotId: 'xi-4', label: 'CM', group: 'MID', x: 26, y: 48 },
      { slotId: 'xi-5', label: 'CM', group: 'MID', x: 74, y: 48 },
      { slotId: 'xi-6', label: 'LB', group: 'DEF', x: 13, y: 69 },
      { slotId: 'xi-7', label: 'CB', group: 'DEF', x: 37, y: 73 },
      { slotId: 'xi-8', label: 'CB', group: 'DEF', x: 63, y: 73 },
      { slotId: 'xi-9', label: 'RB', group: 'DEF', x: 87, y: 69 },
      { slotId: 'xi-10', label: 'GK', group: 'GK', x: 50, y: 90 },
    ],
  },
  {
    id: '4-3-3-hold',
    name: '4-3-3 (Holding)',
    slots: [
      { slotId: 'xi-0', label: 'LW', group: 'FWD', x: 18, y: 15 },
      { slotId: 'xi-1', label: 'ST', group: 'FWD', x: 50, y: 11 },
      { slotId: 'xi-2', label: 'RW', group: 'FWD', x: 82, y: 15 },
      { slotId: 'xi-3', label: 'CM', group: 'MID', x: 26, y: 38 },
      { slotId: 'xi-4', label: 'CM', group: 'MID', x: 74, y: 38 },
      { slotId: 'xi-5', label: 'CDM', group: 'MID', x: 50, y: 53 },
      { slotId: 'xi-6', label: 'LB', group: 'DEF', x: 13, y: 69 },
      { slotId: 'xi-7', label: 'CB', group: 'DEF', x: 37, y: 73 },
      { slotId: 'xi-8', label: 'CB', group: 'DEF', x: 63, y: 73 },
      { slotId: 'xi-9', label: 'RB', group: 'DEF', x: 87, y: 69 },
      { slotId: 'xi-10', label: 'GK', group: 'GK', x: 50, y: 90 },
    ],
  },
  {
    id: '4-2-3-1',
    name: '4-2-3-1 (Wide)',
    slots: [
      { slotId: 'xi-0', label: 'ST', group: 'FWD', x: 50, y: 10 },
      { slotId: 'xi-1', label: 'LM', group: 'MID', x: 16, y: 31 },
      { slotId: 'xi-2', label: 'CAM', group: 'MID', x: 50, y: 30 },
      { slotId: 'xi-3', label: 'RM', group: 'MID', x: 84, y: 31 },
      { slotId: 'xi-4', label: 'CDM', group: 'MID', x: 34, y: 50 },
      { slotId: 'xi-5', label: 'CDM', group: 'MID', x: 66, y: 50 },
      { slotId: 'xi-6', label: 'LB', group: 'DEF', x: 13, y: 69 },
      { slotId: 'xi-7', label: 'CB', group: 'DEF', x: 37, y: 71 },
      { slotId: 'xi-8', label: 'CB', group: 'DEF', x: 63, y: 71 },
      { slotId: 'xi-9', label: 'RB', group: 'DEF', x: 87, y: 69 },
      { slotId: 'xi-10', label: 'GK', group: 'GK', x: 50, y: 90 },
    ],
  },
  {
    id: '4-2-3-1-narrow',
    name: '4-2-3-1 (Narrow)',
    slots: [
      { slotId: 'xi-0', label: 'ST', group: 'FWD', x: 50, y: 10 },
      { slotId: 'xi-1', label: 'CAM', group: 'MID', x: 24, y: 31 },
      { slotId: 'xi-2', label: 'CAM', group: 'MID', x: 50, y: 30 },
      { slotId: 'xi-3', label: 'CAM', group: 'MID', x: 76, y: 31 },
      { slotId: 'xi-4', label: 'CDM', group: 'MID', x: 34, y: 50 },
      { slotId: 'xi-5', label: 'CDM', group: 'MID', x: 66, y: 50 },
      { slotId: 'xi-6', label: 'LB', group: 'DEF', x: 13, y: 69 },
      { slotId: 'xi-7', label: 'CB', group: 'DEF', x: 37, y: 71 },
      { slotId: 'xi-8', label: 'CB', group: 'DEF', x: 63, y: 71 },
      { slotId: 'xi-9', label: 'RB', group: 'DEF', x: 87, y: 69 },
      { slotId: 'xi-10', label: 'GK', group: 'GK', x: 50, y: 90 },
    ],
  },
  {
    id: '4-4-2',
    name: '4-4-2 (Flat)',
    slots: [
      { slotId: 'xi-0', label: 'ST', group: 'FWD', x: 36, y: 14 },
      { slotId: 'xi-1', label: 'ST', group: 'FWD', x: 64, y: 14 },
      { slotId: 'xi-2', label: 'LM', group: 'MID', x: 13, y: 41 },
      { slotId: 'xi-3', label: 'CM', group: 'MID', x: 37, y: 45 },
      { slotId: 'xi-4', label: 'CM', group: 'MID', x: 63, y: 45 },
      { slotId: 'xi-5', label: 'RM', group: 'MID', x: 87, y: 41 },
      { slotId: 'xi-6', label: 'LB', group: 'DEF', x: 13, y: 69 },
      { slotId: 'xi-7', label: 'CB', group: 'DEF', x: 37, y: 73 },
      { slotId: 'xi-8', label: 'CB', group: 'DEF', x: 63, y: 73 },
      { slotId: 'xi-9', label: 'RB', group: 'DEF', x: 87, y: 69 },
      { slotId: 'xi-10', label: 'GK', group: 'GK', x: 50, y: 90 },
    ],
  },
  {
    id: '4-4-2-hold',
    name: '4-4-2 (Holding)',
    slots: [
      { slotId: 'xi-0', label: 'ST', group: 'FWD', x: 36, y: 14 },
      { slotId: 'xi-1', label: 'ST', group: 'FWD', x: 64, y: 14 },
      { slotId: 'xi-2', label: 'LM', group: 'MID', x: 13, y: 39 },
      { slotId: 'xi-3', label: 'CDM', group: 'MID', x: 37, y: 49 },
      { slotId: 'xi-4', label: 'CDM', group: 'MID', x: 63, y: 49 },
      { slotId: 'xi-5', label: 'RM', group: 'MID', x: 87, y: 39 },
      { slotId: 'xi-6', label: 'LB', group: 'DEF', x: 13, y: 69 },
      { slotId: 'xi-7', label: 'CB', group: 'DEF', x: 37, y: 73 },
      { slotId: 'xi-8', label: 'CB', group: 'DEF', x: 63, y: 73 },
      { slotId: 'xi-9', label: 'RB', group: 'DEF', x: 87, y: 69 },
      { slotId: 'xi-10', label: 'GK', group: 'GK', x: 50, y: 90 },
    ],
  },
  {
    id: '4-4-1-1',
    name: '4-4-1-1',
    slots: [
      { slotId: 'xi-0', label: 'ST', group: 'FWD', x: 50, y: 10 },
      { slotId: 'xi-1', label: 'CAM', group: 'MID', x: 50, y: 29 },
      { slotId: 'xi-2', label: 'LM', group: 'MID', x: 13, y: 45 },
      { slotId: 'xi-3', label: 'CM', group: 'MID', x: 37, y: 49 },
      { slotId: 'xi-4', label: 'CM', group: 'MID', x: 63, y: 49 },
      { slotId: 'xi-5', label: 'RM', group: 'MID', x: 87, y: 45 },
      { slotId: 'xi-6', label: 'LB', group: 'DEF', x: 13, y: 70 },
      { slotId: 'xi-7', label: 'CB', group: 'DEF', x: 37, y: 73 },
      { slotId: 'xi-8', label: 'CB', group: 'DEF', x: 63, y: 73 },
      { slotId: 'xi-9', label: 'RB', group: 'DEF', x: 87, y: 70 },
      { slotId: 'xi-10', label: 'GK', group: 'GK', x: 50, y: 90 },
    ],
  },
  {
    id: '4-1-2-1-2',
    name: '4-1-2-1-2 (Narrow)',
    slots: [
      { slotId: 'xi-0', label: 'ST', group: 'FWD', x: 36, y: 11 },
      { slotId: 'xi-1', label: 'ST', group: 'FWD', x: 64, y: 11 },
      { slotId: 'xi-2', label: 'CAM', group: 'MID', x: 50, y: 29 },
      { slotId: 'xi-3', label: 'CM', group: 'MID', x: 26, y: 44 },
      { slotId: 'xi-4', label: 'CM', group: 'MID', x: 74, y: 44 },
      { slotId: 'xi-5', label: 'CDM', group: 'MID', x: 50, y: 55 },
      { slotId: 'xi-6', label: 'LB', group: 'DEF', x: 13, y: 70 },
      { slotId: 'xi-7', label: 'CB', group: 'DEF', x: 37, y: 74 },
      { slotId: 'xi-8', label: 'CB', group: 'DEF', x: 63, y: 74 },
      { slotId: 'xi-9', label: 'RB', group: 'DEF', x: 87, y: 70 },
      { slotId: 'xi-10', label: 'GK', group: 'GK', x: 50, y: 90 },
    ],
  },
  {
    id: '4-1-2-1-2-wide',
    name: '4-1-2-1-2 (Wide)',
    slots: [
      { slotId: 'xi-0', label: 'ST', group: 'FWD', x: 36, y: 11 },
      { slotId: 'xi-1', label: 'ST', group: 'FWD', x: 64, y: 11 },
      { slotId: 'xi-2', label: 'CAM', group: 'MID', x: 50, y: 30 },
      { slotId: 'xi-3', label: 'LM', group: 'MID', x: 14, y: 43 },
      { slotId: 'xi-4', label: 'RM', group: 'MID', x: 86, y: 43 },
      { slotId: 'xi-5', label: 'CDM', group: 'MID', x: 50, y: 54 },
      { slotId: 'xi-6', label: 'LB', group: 'DEF', x: 13, y: 70 },
      { slotId: 'xi-7', label: 'CB', group: 'DEF', x: 37, y: 74 },
      { slotId: 'xi-8', label: 'CB', group: 'DEF', x: 63, y: 74 },
      { slotId: 'xi-9', label: 'RB', group: 'DEF', x: 87, y: 70 },
      { slotId: 'xi-10', label: 'GK', group: 'GK', x: 50, y: 90 },
    ],
  },
  {
    id: '4-2-2-2',
    name: '4-2-2-2',
    slots: [
      { slotId: 'xi-0', label: 'ST', group: 'FWD', x: 36, y: 11 },
      { slotId: 'xi-1', label: 'ST', group: 'FWD', x: 64, y: 11 },
      { slotId: 'xi-2', label: 'CAM', group: 'MID', x: 22, y: 31 },
      { slotId: 'xi-3', label: 'CAM', group: 'MID', x: 78, y: 31 },
      { slotId: 'xi-4', label: 'CDM', group: 'MID', x: 35, y: 50 },
      { slotId: 'xi-5', label: 'CDM', group: 'MID', x: 65, y: 50 },
      { slotId: 'xi-6', label: 'LB', group: 'DEF', x: 13, y: 69 },
      { slotId: 'xi-7', label: 'CB', group: 'DEF', x: 37, y: 73 },
      { slotId: 'xi-8', label: 'CB', group: 'DEF', x: 63, y: 73 },
      { slotId: 'xi-9', label: 'RB', group: 'DEF', x: 87, y: 69 },
      { slotId: 'xi-10', label: 'GK', group: 'GK', x: 50, y: 90 },
    ],
  },
  {
    id: '4-2-4',
    name: '4-2-4',
    slots: [
      { slotId: 'xi-0', label: 'LW', group: 'FWD', x: 14, y: 17 },
      { slotId: 'xi-1', label: 'ST', group: 'FWD', x: 38, y: 12 },
      { slotId: 'xi-2', label: 'ST', group: 'FWD', x: 62, y: 12 },
      { slotId: 'xi-3', label: 'RW', group: 'FWD', x: 86, y: 17 },
      { slotId: 'xi-4', label: 'CM', group: 'MID', x: 35, y: 45 },
      { slotId: 'xi-5', label: 'CM', group: 'MID', x: 65, y: 45 },
      { slotId: 'xi-6', label: 'LB', group: 'DEF', x: 13, y: 69 },
      { slotId: 'xi-7', label: 'CB', group: 'DEF', x: 37, y: 73 },
      { slotId: 'xi-8', label: 'CB', group: 'DEF', x: 63, y: 73 },
      { slotId: 'xi-9', label: 'RB', group: 'DEF', x: 87, y: 69 },
      { slotId: 'xi-10', label: 'GK', group: 'GK', x: 50, y: 90 },
    ],
  },
  {
    id: '4-3-2-1',
    name: '4-3-2-1 (Christmas Tree)',
    slots: [
      { slotId: 'xi-0', label: 'ST', group: 'FWD', x: 50, y: 10 },
      { slotId: 'xi-1', label: 'CAM', group: 'MID', x: 32, y: 29 },
      { slotId: 'xi-2', label: 'CAM', group: 'MID', x: 68, y: 29 },
      { slotId: 'xi-3', label: 'CM', group: 'MID', x: 24, y: 49 },
      { slotId: 'xi-4', label: 'CM', group: 'MID', x: 50, y: 51 },
      { slotId: 'xi-5', label: 'CM', group: 'MID', x: 76, y: 49 },
      { slotId: 'xi-6', label: 'LB', group: 'DEF', x: 13, y: 70 },
      { slotId: 'xi-7', label: 'CB', group: 'DEF', x: 37, y: 73 },
      { slotId: 'xi-8', label: 'CB', group: 'DEF', x: 63, y: 73 },
      { slotId: 'xi-9', label: 'RB', group: 'DEF', x: 87, y: 70 },
      { slotId: 'xi-10', label: 'GK', group: 'GK', x: 50, y: 90 },
    ],
  },
  {
    id: '4-5-1',
    name: '4-5-1',
    slots: [
      { slotId: 'xi-0', label: 'ST', group: 'FWD', x: 50, y: 10 },
      { slotId: 'xi-1', label: 'CAM', group: 'MID', x: 34, y: 29 },
      { slotId: 'xi-2', label: 'CAM', group: 'MID', x: 66, y: 29 },
      { slotId: 'xi-3', label: 'LM', group: 'MID', x: 14, y: 46 },
      { slotId: 'xi-4', label: 'CM', group: 'MID', x: 50, y: 49 },
      { slotId: 'xi-5', label: 'RM', group: 'MID', x: 86, y: 46 },
      { slotId: 'xi-6', label: 'LB', group: 'DEF', x: 13, y: 70 },
      { slotId: 'xi-7', label: 'CB', group: 'DEF', x: 37, y: 73 },
      { slotId: 'xi-8', label: 'CB', group: 'DEF', x: 63, y: 73 },
      { slotId: 'xi-9', label: 'RB', group: 'DEF', x: 87, y: 70 },
      { slotId: 'xi-10', label: 'GK', group: 'GK', x: 50, y: 90 },
    ],
  },
  {
    id: '3-5-2',
    name: '3-5-2',
    slots: [
      { slotId: 'xi-0', label: 'ST', group: 'FWD', x: 36, y: 11 },
      { slotId: 'xi-1', label: 'ST', group: 'FWD', x: 64, y: 11 },
      { slotId: 'xi-2', label: 'CAM', group: 'MID', x: 50, y: 30 },
      { slotId: 'xi-3', label: 'LM', group: 'MID', x: 13, y: 44 },
      { slotId: 'xi-4', label: 'CDM', group: 'MID', x: 36, y: 50 },
      { slotId: 'xi-5', label: 'CDM', group: 'MID', x: 64, y: 50 },
      { slotId: 'xi-6', label: 'RM', group: 'MID', x: 87, y: 44 },
      { slotId: 'xi-7', label: 'CB', group: 'DEF', x: 24, y: 71 },
      { slotId: 'xi-8', label: 'CB', group: 'DEF', x: 50, y: 73 },
      { slotId: 'xi-9', label: 'CB', group: 'DEF', x: 76, y: 71 },
      { slotId: 'xi-10', label: 'GK', group: 'GK', x: 50, y: 90 },
    ],
  },
  {
    id: '3-4-2-1',
    name: '3-4-2-1',
    slots: [
      { slotId: 'xi-0', label: 'ST', group: 'FWD', x: 50, y: 10 },
      { slotId: 'xi-1', label: 'CAM', group: 'MID', x: 32, y: 29 },
      { slotId: 'xi-2', label: 'CAM', group: 'MID', x: 68, y: 29 },
      { slotId: 'xi-3', label: 'LM', group: 'MID', x: 13, y: 47 },
      { slotId: 'xi-4', label: 'CM', group: 'MID', x: 38, y: 50 },
      { slotId: 'xi-5', label: 'CM', group: 'MID', x: 62, y: 50 },
      { slotId: 'xi-6', label: 'RM', group: 'MID', x: 87, y: 47 },
      { slotId: 'xi-7', label: 'CB', group: 'DEF', x: 24, y: 71 },
      { slotId: 'xi-8', label: 'CB', group: 'DEF', x: 50, y: 73 },
      { slotId: 'xi-9', label: 'CB', group: 'DEF', x: 76, y: 71 },
      { slotId: 'xi-10', label: 'GK', group: 'GK', x: 50, y: 90 },
    ],
  },
  {
    id: '3-4-3',
    name: '3-4-3',
    slots: [
      { slotId: 'xi-0', label: 'LW', group: 'FWD', x: 18, y: 15 },
      { slotId: 'xi-1', label: 'ST', group: 'FWD', x: 50, y: 11 },
      { slotId: 'xi-2', label: 'RW', group: 'FWD', x: 82, y: 15 },
      { slotId: 'xi-3', label: 'LM', group: 'MID', x: 13, y: 43 },
      { slotId: 'xi-4', label: 'CM', group: 'MID', x: 38, y: 46 },
      { slotId: 'xi-5', label: 'CM', group: 'MID', x: 62, y: 46 },
      { slotId: 'xi-6', label: 'RM', group: 'MID', x: 87, y: 43 },
      { slotId: 'xi-7', label: 'CB', group: 'DEF', x: 24, y: 71 },
      { slotId: 'xi-8', label: 'CB', group: 'DEF', x: 50, y: 73 },
      { slotId: 'xi-9', label: 'CB', group: 'DEF', x: 76, y: 71 },
      { slotId: 'xi-10', label: 'GK', group: 'GK', x: 50, y: 90 },
    ],
  },
  {
    id: '5-3-2',
    name: '5-3-2',
    slots: [
      { slotId: 'xi-0', label: 'ST', group: 'FWD', x: 36, y: 14 },
      { slotId: 'xi-1', label: 'ST', group: 'FWD', x: 64, y: 14 },
      { slotId: 'xi-2', label: 'CM', group: 'MID', x: 25, y: 41 },
      { slotId: 'xi-3', label: 'CM', group: 'MID', x: 50, y: 45 },
      { slotId: 'xi-4', label: 'CM', group: 'MID', x: 75, y: 41 },
      { slotId: 'xi-5', label: 'LWB', group: 'DEF', x: 11, y: 63 },
      { slotId: 'xi-6', label: 'CB', group: 'DEF', x: 30, y: 72 },
      { slotId: 'xi-7', label: 'CB', group: 'DEF', x: 50, y: 74 },
      { slotId: 'xi-8', label: 'CB', group: 'DEF', x: 70, y: 72 },
      { slotId: 'xi-9', label: 'RWB', group: 'DEF', x: 89, y: 63 },
      { slotId: 'xi-10', label: 'GK', group: 'GK', x: 50, y: 90 },
    ],
  },
  {
    id: '5-2-1-2',
    name: '5-2-1-2',
    slots: [
      { slotId: 'xi-0', label: 'ST', group: 'FWD', x: 36, y: 11 },
      { slotId: 'xi-1', label: 'ST', group: 'FWD', x: 64, y: 11 },
      { slotId: 'xi-2', label: 'CAM', group: 'MID', x: 50, y: 30 },
      { slotId: 'xi-3', label: 'CM', group: 'MID', x: 34, y: 48 },
      { slotId: 'xi-4', label: 'CM', group: 'MID', x: 66, y: 48 },
      { slotId: 'xi-5', label: 'LWB', group: 'DEF', x: 11, y: 63 },
      { slotId: 'xi-6', label: 'CB', group: 'DEF', x: 30, y: 72 },
      { slotId: 'xi-7', label: 'CB', group: 'DEF', x: 50, y: 74 },
      { slotId: 'xi-8', label: 'CB', group: 'DEF', x: 70, y: 72 },
      { slotId: 'xi-9', label: 'RWB', group: 'DEF', x: 89, y: 63 },
      { slotId: 'xi-10', label: 'GK', group: 'GK', x: 50, y: 90 },
    ],
  },
  {
    id: '5-4-1',
    name: '5-4-1',
    slots: [
      { slotId: 'xi-0', label: 'ST', group: 'FWD', x: 50, y: 12 },
      { slotId: 'xi-1', label: 'LM', group: 'MID', x: 14, y: 39 },
      { slotId: 'xi-2', label: 'CM', group: 'MID', x: 38, y: 43 },
      { slotId: 'xi-3', label: 'CM', group: 'MID', x: 62, y: 43 },
      { slotId: 'xi-4', label: 'RM', group: 'MID', x: 86, y: 39 },
      { slotId: 'xi-5', label: 'LWB', group: 'DEF', x: 11, y: 63 },
      { slotId: 'xi-6', label: 'CB', group: 'DEF', x: 30, y: 72 },
      { slotId: 'xi-7', label: 'CB', group: 'DEF', x: 50, y: 74 },
      { slotId: 'xi-8', label: 'CB', group: 'DEF', x: 70, y: 72 },
      { slotId: 'xi-9', label: 'RWB', group: 'DEF', x: 89, y: 63 },
      { slotId: 'xi-10', label: 'GK', group: 'GK', x: 50, y: 90 },
    ],
  },
];

const SUB_COUNT = 9; // EA FC Kick-Off matchday bench (9 substitutes)
const MAX_RESERVES = 32; // EA FC max club roster: 11 XI + 9 Subs + 32 Reserves = 52 total

type SlotKey = string; // 'xi-0'..'xi-10', 'sub-0'..'sub-6', 'res-0'..'res-N'

interface SavedSquadLayout {
  formationId: string;
  assignments: Record<SlotKey, number | null>;
}

interface SquadPitchBuilderProps {
  managerId: number;
  managerName: string;
  clubName: string;
  squadCount: number;
  soldCount: number;
}

function getMiniTheme(ovr: number): { border: string; bg: string; text: string } {
  if (ovr >= 90) {
    return {
      border: 'from-amber-200 via-yellow-400 to-amber-600',
      bg: 'from-[#102561] via-[#1b3a8a] to-[#0a1433]',
      text: 'text-amber-200',
    };
  }
  if (ovr >= 86) {
    return {
      border: 'from-yellow-100 via-amber-400 to-yellow-700',
      bg: 'from-[#5a4212] via-[#9e7724] to-[#3a2909]',
      text: 'text-[#fff7d6]',
    };
  }
  if (ovr >= 82) {
    return {
      border: 'from-amber-200 via-yellow-500 to-amber-800',
      bg: 'from-[#493714] via-[#7c5f20] to-[#2e220a]',
      text: 'text-amber-50',
    };
  }
  return {
    border: 'from-slate-200 via-slate-400 to-slate-600',
    bg: 'from-[#334155] via-[#64748b] to-[#1e293b]',
    text: 'text-white',
  };
}

function getPositionFit(player: Player, slot: FormationSlot): 'exact' | 'alt' | 'group' | 'out' {
  const pos = player.position.toUpperCase();
  const target = slot.label.toUpperCase();
  if (pos === target) return 'exact';
  const alts = player.alternatePositions
    .split(/[\s,]+/)
    .map((s) => s.trim().toUpperCase())
    .filter(Boolean);
  if (alts.includes(target)) return 'alt';
  if (player.posGroup === slot.group) return 'group';
  return 'out';
}

function getLastName(name: string): string {
  const parts = name.trim().split(/\s+/);
  return (parts[parts.length - 1] || name).toUpperCase();
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ''}${parts[parts.length - 1][0] ?? ''}`.toUpperCase();
}

const miniImgCache = new Map<number, string | null>();

const PitchFutMiniCard: React.FC<{
  player: Player;
  slotLabel?: string;
  fit?: 'exact' | 'alt' | 'group' | 'out';
  isSelected?: boolean;
}> = ({ player, slotLabel, fit, isSelected }) => {
  const [imgUrl, setImgUrl] = useState<string | null>(() => {
    if (player.imageUrl && player.imageUrl !== '__NONE__') return player.imageUrl;
    return miniImgCache.get(player.id) ?? null;
  });
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
    if (player.imageUrl && player.imageUrl !== '__NONE__') {
      miniImgCache.set(player.id, player.imageUrl);
      setImgUrl(player.imageUrl);
      return;
    }
    if (miniImgCache.has(player.id)) {
      setImgUrl(miniImgCache.get(player.id) ?? null);
      return;
    }
    let cancelled = false;
    fetch(`/api/players/${player.id}/image`)
      .then((r) => r.json())
      .then((d: { imageUrl?: string | null }) => {
        const u = d.imageUrl ?? null;
        miniImgCache.set(player.id, u);
        if (!cancelled) setImgUrl(u);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [player.id, player.imageUrl]);

  const theme = getMiniTheme(player.ovr);
  const fitDot =
    fit === 'exact'
      ? 'bg-emerald-400'
      : fit === 'alt'
        ? 'bg-lime-400'
        : fit === 'group'
          ? 'bg-amber-400'
          : fit === 'out'
            ? 'bg-red-500'
            : null;

  return (
    <div
      className={`group relative w-[74px] sm:w-[88px] select-none cursor-grab active:cursor-grabbing transition-transform hover:scale-105 ${
        isSelected ? 'scale-105 ring-2 ring-emerald-400 rounded-xl shadow-[0_0_20px_rgba(16,185,129,0.7)]' : ''
      }`}
    >
      {/* Shield */}
      <div className={`fut-shield w-full h-[96px] sm:h-[112px] p-[2px] bg-gradient-to-b ${theme.border} shadow-xl`}>
        <div
          className={`fut-shield relative w-full h-full bg-gradient-to-b ${theme.bg} flex flex-col justify-between overflow-hidden px-1.5 pt-2 pb-3`}
        >
          {/* Top OVR/POS + Portrait */}
          <div className="flex items-start justify-between">
            <div className="flex flex-col items-center leading-none z-10">
              <span className={`text-sm sm:text-base font-black tabular-nums ${theme.text}`}>{player.ovr}</span>
              <span className={`text-[8px] sm:text-[9px] font-extrabold ${theme.text} opacity-90`}>
                {player.position}
              </span>
            </div>

            <div className="relative flex-1 flex justify-end items-end -mr-0.5 -mt-0.5">
              {imgUrl && !failed ? (
                <img
                  src={imgUrl}
                  alt={player.name}
                  draggable={false}
                  onError={() => setFailed(true)}
                  className="w-11 h-11 sm:w-13 sm:h-13 object-contain object-bottom drop-shadow"
                />
              ) : (
                <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-full bg-white/15 flex items-center justify-center text-[10px] font-black text-white/90">
                  {getInitials(player.name)}
                </div>
              )}
            </div>
          </div>

          {/* Nameplate */}
          <div className="text-center z-10">
            <div
              className={`text-[9px] sm:text-[10px] font-black tracking-tight truncate ${theme.text}`}
              title={`${player.name} (${player.ovr} ${player.position})`}
            >
              {getLastName(player.name)}
            </div>
          </div>
        </div>
      </div>

      {/* Slot Position Pill Under Card */}
      {slotLabel && (
        <div className="mt-0.5 flex items-center justify-center gap-1">
          <span className="inline-flex items-center gap-1 rounded-md bg-slate-950/90 border border-white/15 px-1.5 py-0.5 text-[9px] font-extrabold text-white shadow">
            {fitDot && <span className={`h-1.5 w-1.5 rounded-full ${fitDot}`} />}
            {slotLabel}
          </span>
        </div>
      )}
    </div>
  );
};

export const SquadPitchBuilder: React.FC<SquadPitchBuilderProps> = ({
  managerId,
  managerName,
  clubName,
  squadCount,
  soldCount,
}) => {
  const storageKey = `fc27_squad_layout_v1_${managerId}`;

  const [players, setPlayers] = useState<Player[]>([]);
  const [formationId, setFormationId] = useState<string>(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved) return (JSON.parse(saved) as SavedSquadLayout).formationId || '4-3-3';
    } catch {
      // ignore
    }
    return '4-3-3';
  });
  const [assignments, setAssignments] = useState<Record<SlotKey, number | null>>(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved) return (JSON.parse(saved) as SavedSquadLayout).assignments || {};
    } catch {
      // ignore
    }
    return {};
  });

  const [dragSourceSlot, setDragSourceSlot] = useState<SlotKey | null>(null);
  const [dragOverSlot, setDragOverSlot] = useState<SlotKey | null>(null);
  const [selectedSlot, setSelectedSlot] = useState<SlotKey | null>(null);
  const [showAllReserves, setShowAllReserves] = useState(false);

  const formation = useMemo(
    () => FORMATIONS.find((f) => f.id === formationId) ?? FORMATIONS[0],
    [formationId]
  );

  // Fetch manager's drafted players whenever squad changes
  useEffect(() => {
    fetch(`/api/players?status=SOLD&managerId=${managerId}`)
      .then((r) => r.json())
      .then((d: Player[]) => setPlayers(d))
      .catch(() => {});
  }, [managerId, squadCount, soldCount]);

  // Persist layout to localStorage
  useEffect(() => {
    try {
      const payload: SavedSquadLayout = { formationId, assignments };
      localStorage.setItem(storageKey, JSON.stringify(payload));
    } catch {
      // ignore
    }
  }, [storageKey, formationId, assignments]);

  // Reconcile newly drafted players into open slots (and prune any reverted players)
  useEffect(() => {
    const validIds = new Set(players.map((p) => p.id));
    setAssignments((prev) => {
      const next: Record<SlotKey, number | null> = {};
      const assignedIds = new Set<number>();

      // Keep valid existing assignments
      for (const [k, pid] of Object.entries(prev)) {
        if (pid !== null && validIds.has(pid) && !assignedIds.has(pid)) {
          next[k] = pid;
          assignedIds.add(pid);
        }
      }

      // Place any unassigned players (newly won!) into best open XI slot, else SUB, else RES
      const unassigned = players.filter((p) => !assignedIds.has(p.id));
      for (const p of unassigned) {
        // 1. Exact position match in open XI slot
        let targetKey: SlotKey | null = null;
        for (const s of formation.slots) {
          if (!next[s.slotId] && getPositionFit(p, s) === 'exact') {
            targetKey = s.slotId;
            break;
          }
        }
        // 2. Alternate position or same group match in open XI slot
        if (!targetKey) {
          for (const s of formation.slots) {
            const fit = getPositionFit(p, s);
            if (!next[s.slotId] && (fit === 'alt' || fit === 'group')) {
              targetKey = s.slotId;
              break;
            }
          }
        }
        // 3. Any open XI slot (if not GK, or if GK slot open)
        if (!targetKey) {
          for (const s of formation.slots) {
            if (!next[s.slotId]) {
              targetKey = s.slotId;
              break;
            }
          }
        }
        // 4. Open Substitute slot (sub-0..sub-6)
        if (!targetKey) {
          for (let i = 0; i < SUB_COUNT; i++) {
            const sk = `sub-${i}`;
            if (!next[sk]) {
              targetKey = sk;
              break;
            }
          }
        }
        // 5. Open Reserve slot (up to MAX_RESERVES = 32)
        if (!targetKey) {
          let rIdx = 0;
          while (rIdx < MAX_RESERVES && next[`res-${rIdx}`]) rIdx++;
          if (rIdx < MAX_RESERVES) {
            targetKey = `res-${rIdx}`;
          }
        }

        if (targetKey) {
          next[targetKey] = p.id;
          assignedIds.add(p.id);
        }
      }

      return next;
    });
  }, [players, formation]);

  const playerMap = useMemo(() => {
    const map = new Map<number, Player>();
    for (const p of players) map.set(p.id, p);
    return map;
  }, [players]);

  const autoFillBestXI = () => {
    const sorted = [...players].sort((a, b) => b.ovr - a.ovr);
    const used = new Set<number>();
    const next: Record<SlotKey, number | null> = {};

    // Pass 1: exact matches
    for (const s of formation.slots) {
      const match = sorted.find((p) => !used.has(p.id) && getPositionFit(p, s) === 'exact');
      if (match) {
        next[s.slotId] = match.id;
        used.add(match.id);
      }
    }
    // Pass 2: alt matches
    for (const s of formation.slots) {
      if (next[s.slotId]) continue;
      const match = sorted.find((p) => !used.has(p.id) && getPositionFit(p, s) === 'alt');
      if (match) {
        next[s.slotId] = match.id;
        used.add(match.id);
      }
    }
    // Pass 3: group matches
    for (const s of formation.slots) {
      if (next[s.slotId]) continue;
      const match = sorted.find((p) => !used.has(p.id) && getPositionFit(p, s) === 'group');
      if (match) {
        next[s.slotId] = match.id;
        used.add(match.id);
      }
    }
    // Pass 4: highest OVR remaining for any open XI slot
    for (const s of formation.slots) {
      if (next[s.slotId]) continue;
      const match = sorted.find((p) => !used.has(p.id));
      if (match) {
        next[s.slotId] = match.id;
        used.add(match.id);
      }
    }
    // Remaining go to subs (0..8), then reserves (up to 32)
    const leftover = sorted.filter((p) => !used.has(p.id));
    leftover.forEach((p, idx) => {
      if (idx < SUB_COUNT) next[`sub-${idx}`] = p.id;
      else if (idx - SUB_COUNT < MAX_RESERVES) next[`res-${idx - SUB_COUNT}`] = p.id;
    });

    setAssignments(next);
    setSelectedSlot(null);
  };

  const swapSlots = (fromSlot: SlotKey, toSlot: SlotKey) => {
    if (fromSlot === toSlot) return;
    setAssignments((prev) => {
      const next = { ...prev };
      const fromPlayer = next[fromSlot] ?? null;
      const toPlayer = next[toSlot] ?? null;
      next[toSlot] = fromPlayer;
      next[fromSlot] = toPlayer;
      return next;
    });
  };

  const handleDragStart = (slotKey: SlotKey, e: React.DragEvent) => {
    if (!assignments[slotKey]) {
      e.preventDefault();
      return;
    }
    setDragSourceSlot(slotKey);
    e.dataTransfer.setData('text/plain', slotKey);
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleDragOver = (slotKey: SlotKey, e: React.DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (dragOverSlot !== slotKey) setDragOverSlot(slotKey);
  };

  const handleDrop = (targetSlot: SlotKey, e: React.DragEvent) => {
    e.preventDefault();
    const sourceSlot = dragSourceSlot || e.dataTransfer.getData('text/plain');
    if (sourceSlot && sourceSlot !== targetSlot) {
      swapSlots(sourceSlot, targetSlot);
    }
    setDragSourceSlot(null);
    setDragOverSlot(null);
    setSelectedSlot(null);
  };

  const handleSlotClick = (slotKey: SlotKey) => {
    if (!selectedSlot) {
      if (assignments[slotKey]) setSelectedSlot(slotKey);
      return;
    }
    if (selectedSlot === slotKey) {
      setSelectedSlot(null);
      return;
    }
    swapSlots(selectedSlot, slotKey);
    setSelectedSlot(null);
  };

  // Compute XI average OVR
  const xiPlayers = formation.slots
    .map((s) => (assignments[s.slotId] ? playerMap.get(assignments[s.slotId]!) : null))
    .filter((p): p is Player => Boolean(p));
  const avgOvr =
    xiPlayers.length > 0 ? Math.round(xiPlayers.reduce((sum, p) => sum + p.ovr, 0) / xiPlayers.length) : 0;

  // Determine reserve slots to show (up to EA FC's 32 max reserves)
  const { reserveKeys, reserveOccupiedCount } = useMemo(() => {
    const existingRes = Object.keys(assignments)
      .filter((k) => k.startsWith('res-') && assignments[k] !== null)
      .map((k) => Number.parseInt(k.replace('res-', ''), 10))
      .filter((n) => Number.isFinite(n) && n >= 0 && n < MAX_RESERVES);
    const maxIdx = existingRes.length > 0 ? Math.max(...existingRes) + 1 : 0;
    const count = showAllReserves ? MAX_RESERVES : Math.min(MAX_RESERVES, Math.max(8, maxIdx + 2));
    return {
      reserveKeys: Array.from({ length: count }, (_, i) => `res-${i}`),
      reserveOccupiedCount: existingRes.length,
    };
  }, [assignments, showAllReserves]);

  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-900/95 p-4 sm:p-5 space-y-4 shadow-2xl">
      {/* Header Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-emerald-400" />
            <h3 className="text-lg font-black text-white">
              {clubName} — Live FUT Draft Squad Builder
            </h3>
            {avgOvr > 0 && (
              <span className="rounded-lg bg-amber-400/20 border border-amber-400/40 px-2.5 py-0.5 text-xs font-black text-amber-300">
                XI RATING: {avgOvr}
              </span>
            )}
          </div>
          <p className="text-xs text-slate-400 mt-0.5">
            Drag &amp; drop (or tap two cards to swap) between Starting XI, Substitutes, and Reserves. New signings appear automatically!
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={formationId}
            onChange={(e) => setFormationId(e.target.value)}
            aria-label="Formation"
            className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs font-bold text-white focus:border-emerald-400 focus:outline-none"
          >
            {FORMATIONS.map((f) => (
              <option key={f.id} value={f.id}>
                Formation: {f.name}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={autoFillBestXI}
            disabled={players.length === 0}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 disabled:opacity-40 px-3 py-2 text-xs font-bold text-emerald-300 transition"
          >
            <Wand2 className="h-3.5 w-3.5" />
            Auto-Fill Best XI
          </button>
        </div>
      </div>

      {selectedSlot && (
        <div className="flex items-center justify-between rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3.5 py-2 text-xs text-emerald-200">
          <span className="inline-flex items-center gap-2 font-semibold">
            <ArrowLeftRight className="h-3.5 w-3.5" />
            Tap any other pitch, substitute, or reserve slot to swap/move this player.
          </span>
          <button onClick={() => setSelectedSlot(null)} className="font-bold underline">
            Cancel
          </button>
        </div>
      )}

      {/* FOOTBALL PITCH */}
      <div className="relative w-full h-[620px] sm:h-[720px] rounded-2xl overflow-hidden border-2 border-emerald-500/30 shadow-inner bg-emerald-950">
        {/* Mowed Grass Stripes */}
        <div
          className="absolute inset-0"
          style={{
            backgroundImage:
              'repeating-linear-gradient(180deg, #0b4f2f 0px, #0b4f2f 54px, #0e5c37 54px, #0e5c37 108px)',
          }}
        />
        {/* Stadium Vignette */}
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_45%,rgba(2,6,23,0.55)_100%)]" />

        {/* Crisp SVG Pitch Lines */}
        <svg
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          className="pointer-events-none absolute inset-0 w-full h-full opacity-35"
        >
          {/* Outer boundary */}
          <rect x="3" y="3" width="94" height="94" fill="none" stroke="white" strokeWidth="0.4" />
          {/* Halfway line */}
          <line x1="3" y1="50" x2="97" y2="50" stroke="white" strokeWidth="0.4" />
          {/* Center circle */}
          <ellipse cx="50" cy="50" rx="12" ry="9" fill="none" stroke="white" strokeWidth="0.4" />
          <circle cx="50" cy="50" r="0.6" fill="white" />
          {/* Top Penalty Box */}
          <rect x="24" y="3" width="52" height="15" fill="none" stroke="white" strokeWidth="0.4" />
          <rect x="37" y="3" width="26" height="6" fill="none" stroke="white" strokeWidth="0.4" />
          {/* Bottom Penalty Box */}
          <rect x="24" y="82" width="52" height="15" fill="none" stroke="white" strokeWidth="0.4" />
          <rect x="37" y="91" width="26" height="6" fill="none" stroke="white" strokeWidth="0.4" />
        </svg>

        {/* 11 Starting XI Formation Slots */}
        {formation.slots.map((slot) => {
          const pid = assignments[slot.slotId] ?? null;
          const player = pid ? playerMap.get(pid) ?? null : null;
          const isOver = dragOverSlot === slot.slotId;
          const isSel = selectedSlot === slot.slotId;

          return (
            <div
              key={slot.slotId}
              draggable={Boolean(player)}
              onDragStart={(e) => handleDragStart(slot.slotId, e)}
              onDragOver={(e) => handleDragOver(slot.slotId, e)}
              onDragLeave={() => setDragOverSlot(null)}
              onDrop={(e) => handleDrop(slot.slotId, e)}
              onDragEnd={() => {
                setDragSourceSlot(null);
                setDragOverSlot(null);
              }}
              onClick={() => handleSlotClick(slot.slotId)}
              style={{ left: `${slot.x}%`, top: `${slot.y}%` }}
              className={`absolute -translate-x-1/2 -translate-y-1/2 z-10 transition-all ${
                isOver ? 'scale-110 z-20' : ''
              }`}
            >
              {player ? (
                <PitchFutMiniCard
                  player={player}
                  slotLabel={slot.label}
                  fit={getPositionFit(player, slot)}
                  isSelected={isSel}
                />
              ) : (
                <div
                  className={`w-[70px] sm:w-[82px] h-[90px] sm:h-[104px] fut-shield flex flex-col items-center justify-center border-2 border-dashed transition cursor-pointer ${
                    isOver
                      ? 'bg-emerald-400/35 border-emerald-300'
                      : 'bg-slate-950/55 border-white/25 hover:border-emerald-400/70'
                  }`}
                >
                  <span className="text-xs font-black text-white/80">{slot.label}</span>
                  <span className="text-[9px] text-emerald-200/70 mt-0.5">Drop</span>
                </div>
              )}
            </div>
          );
        })}

        {/* Empty Squad Helper Overlay */}
        {players.length === 0 && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center z-20">
            <div className="rounded-2xl bg-slate-950/85 border border-emerald-500/30 px-6 py-4 text-center backdrop-blur">
              <div className="text-sm font-black text-white">{managerName}&apos;s Starting XI</div>
              <div className="text-xs text-slate-400 mt-1">
                Win players in the live auction above and they&apos;ll appear right here on your pitch!
              </div>
            </div>
          </div>
        )}
      </div>

      {/* SUBSTITUTES BENCH (9 SLOTS — EA FC KICK-OFF) */}
      <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3.5">
        <div className="flex items-center justify-between mb-2.5">
          <span className="text-xs font-black uppercase tracking-wider text-emerald-400">
            Substitutes Bench ({SUB_COUNT})
          </span>
          <span className="text-[11px] text-slate-500">FC27 Kick-Off Matchday Bench • Drag onto pitch</span>
        </div>
        <div className="flex flex-wrap gap-2.5 justify-center sm:justify-start">
          {Array.from({ length: SUB_COUNT }, (_, i) => {
            const slotKey = `sub-${i}`;
            const pid = assignments[slotKey] ?? null;
            const player = pid ? playerMap.get(pid) ?? null : null;
            const isOver = dragOverSlot === slotKey;
            const isSel = selectedSlot === slotKey;

            return (
              <div
                key={slotKey}
                draggable={Boolean(player)}
                onDragStart={(e) => handleDragStart(slotKey, e)}
                onDragOver={(e) => handleDragOver(slotKey, e)}
                onDragLeave={() => setDragOverSlot(null)}
                onDrop={(e) => handleDrop(slotKey, e)}
                onDragEnd={() => {
                  setDragSourceSlot(null);
                  setDragOverSlot(null);
                }}
                onClick={() => handleSlotClick(slotKey)}
                className={`transition-transform ${isOver ? 'scale-105' : ''}`}
              >
                {player ? (
                  <PitchFutMiniCard player={player} slotLabel={`SUB ${i + 1}`} isSelected={isSel} />
                ) : (
                  <div
                    className={`w-[74px] sm:w-[88px] h-[96px] sm:h-[112px] rounded-xl border border-dashed flex flex-col items-center justify-center text-[10px] font-bold transition ${
                      isOver
                        ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                        : 'border-slate-700 bg-slate-900/60 text-slate-500'
                    }`}
                  >
                    <span>SUB {i + 1}</span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* RESERVES BENCH (UP TO 32 — EA FC CLUB LIMIT) */}
      <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
          <span className="text-xs font-black uppercase tracking-wider text-amber-400">
            Reserves ({reserveOccupiedCount} / {MAX_RESERVES} max)
          </span>
          <div className="flex items-center gap-3">
            <span className="text-[11px] text-slate-500">11 XI + 9 Subs + 32 Reserves (52 max)</span>
            <button
              type="button"
              onClick={() => setShowAllReserves((v) => !v)}
              className="rounded-lg border border-amber-500/30 bg-amber-500/10 hover:bg-amber-500/20 px-2.5 py-1 text-[11px] font-bold text-amber-300 transition"
            >
              {showAllReserves ? 'Compact View' : `Show All ${MAX_RESERVES} Slots`}
            </button>
          </div>
        </div>
        <div className="flex flex-wrap gap-2.5 justify-center sm:justify-start">
          {reserveKeys.map((slotKey, i) => {
            const pid = assignments[slotKey] ?? null;
            const player = pid ? playerMap.get(pid) ?? null : null;
            const isOver = dragOverSlot === slotKey;
            const isSel = selectedSlot === slotKey;

            return (
              <div
                key={slotKey}
                draggable={Boolean(player)}
                onDragStart={(e) => handleDragStart(slotKey, e)}
                onDragOver={(e) => handleDragOver(slotKey, e)}
                onDragLeave={() => setDragOverSlot(null)}
                onDrop={(e) => handleDrop(slotKey, e)}
                onDragEnd={() => {
                  setDragSourceSlot(null);
                  setDragOverSlot(null);
                }}
                onClick={() => handleSlotClick(slotKey)}
                className={`transition-transform ${isOver ? 'scale-105' : ''}`}
              >
                {player ? (
                  <PitchFutMiniCard player={player} slotLabel="RES" isSelected={isSel} />
                ) : (
                  <div
                    className={`w-[74px] sm:w-[88px] h-[96px] sm:h-[112px] rounded-xl border border-dashed flex flex-col items-center justify-center text-[10px] font-bold transition ${
                      isOver
                        ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                        : 'border-slate-800 bg-slate-900/40 text-slate-600'
                    }`}
                  >
                    <span>RES {i + 1}</span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

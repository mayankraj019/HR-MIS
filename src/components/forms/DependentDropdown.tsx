"use client";

import React, { useState } from "react";
import { Select } from "@/components/ui/Select";

// Master Geography Data for Swayamshree Project (SSP 2.0)
const GEOGRAPHY_DATA = {
  states: [{ value: "GUJ", label: "Gujarat" }],
  districts: {
    GUJ: [
      { value: "DAHOD", label: "Dahod" },
      { value: "PANCHMAHAL", label: "Panchmahal" },
      { value: "CHHOTA_UDEPUR", label: "Chhota Udepur" },
    ],
  },
  blocks: {
    DAHOD: [
      { value: "JHALOD", label: "Jhalod" },
      { value: "FATEPURA", label: "Fatepura" },
      { value: "LIMKHEDA", label: "Limkheda" },
    ],
    PANCHMAHAL: [
      { value: "GODHRA", label: "Godhra" },
      { value: "HALOL", label: "Halol" },
    ],
    CHHOTA_UDEPUR: [
      { value: "JETPUR_PAVI", label: "Jetpur Pavi" },
      { value: "KAVANT", label: "Kavant" },
    ],
  },
  villages: {
    JHALOD: [
      { value: "VIL_001", label: "Mahuwa" },
      { value: "VIL_002", label: "Kalisankrai" },
      { value: "VIL_003", label: "Dungra" },
    ],
    FATEPURA: [
      { value: "VIL_004", label: "Sukhsar" },
      { value: "VIL_005", label: "Bhatwada" },
    ],
    LIMKHEDA: [
      { value: "VIL_006", label: "Dudhia" },
      { value: "VIL_007", label: "Singvad" },
    ],
  },
};

export interface DependentDropdownValue {
  state: string;
  district: string;
  block: string;
  village: string;
}

interface DependentDropdownProps {
  value?: DependentDropdownValue;
  onChange?: (val: DependentDropdownValue) => void;
  required?: boolean;
}

export function DependentDropdown({
  value = { state: "GUJ", district: "", block: "", village: "" },
  onChange,
  required = true,
}: DependentDropdownProps) {
  const [selectedState, setSelectedState] = useState(value.state || "GUJ");
  const [selectedDistrict, setSelectedDistrict] = useState(value.district || "");
  const [selectedBlock, setSelectedBlock] = useState(value.block || "");
  const [selectedVillage, setSelectedVillage] = useState(value.village || "");

  const handleStateChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const newState = e.target.value;
    setSelectedState(newState);
    setSelectedDistrict("");
    setSelectedBlock("");
    setSelectedVillage("");
    onChange?.({ state: newState, district: "", block: "", village: "" });
  };

  const handleDistrictChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const newDistrict = e.target.value;
    setSelectedDistrict(newDistrict);
    setSelectedBlock("");
    setSelectedVillage("");
    onChange?.({
      state: selectedState,
      district: newDistrict,
      block: "",
      village: "",
    });
  };

  const handleBlockChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const newBlock = e.target.value;
    setSelectedBlock(newBlock);
    setSelectedVillage("");
    onChange?.({
      state: selectedState,
      district: selectedDistrict,
      block: newBlock,
      village: "",
    });
  };

  const handleVillageChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const newVillage = e.target.value;
    setSelectedVillage(newVillage);
    onChange?.({
      state: selectedState,
      district: selectedDistrict,
      block: selectedBlock,
      village: newVillage,
    });
  };

  const districtOptions =
    (selectedState && GEOGRAPHY_DATA.districts[selectedState as keyof typeof GEOGRAPHY_DATA.districts]) || [];
  const blockOptions =
    (selectedDistrict && GEOGRAPHY_DATA.blocks[selectedDistrict as keyof typeof GEOGRAPHY_DATA.blocks]) || [];
  const villageOptions =
    (selectedBlock && GEOGRAPHY_DATA.villages[selectedBlock as keyof typeof GEOGRAPHY_DATA.villages]) || [];

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-left">
      <Select
        label="State"
        options={GEOGRAPHY_DATA.states}
        value={selectedState}
        onChange={handleStateChange}
        requiredIndicator={required}
      />
      <Select
        label="District"
        placeholder="Select District"
        options={districtOptions}
        value={selectedDistrict}
        onChange={handleDistrictChange}
        disabled={!selectedState}
        requiredIndicator={required}
      />
      <Select
        label="Block / Taluka"
        placeholder="Select Block"
        options={blockOptions}
        value={selectedBlock}
        onChange={handleBlockChange}
        disabled={!selectedDistrict}
        requiredIndicator={required}
      />
      <Select
        label="Village"
        placeholder="Select Village"
        options={villageOptions}
        value={selectedVillage}
        onChange={handleVillageChange}
        disabled={!selectedBlock}
        requiredIndicator={required}
      />
    </div>
  );
}

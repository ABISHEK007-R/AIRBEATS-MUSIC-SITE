import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { DEFAULT_LOCATION, locationStore } from '../services/locationStore';

const LocationContext = createContext(null);

export function LocationProvider({ children }) {
  const [location, setLocation] = useState(DEFAULT_LOCATION);
  const [pickerVisible, setPickerVisible] = useState(false);

  useEffect(() => {
    locationStore.load().then(setLocation).catch(() => {});
  }, []);

  const selectLocation = useCallback(async (nextLocation) => {
    const saved = await locationStore.save(nextLocation);
    setLocation(saved);
    setPickerVisible(false);
  }, []);

  return (
    <LocationContext.Provider
      value={{
        location,
        pickerVisible,
        setPickerVisible,
        selectLocation,
      }}
    >
      {children}
    </LocationContext.Provider>
  );
}

export function useLocation() {
  const ctx = useContext(LocationContext);
  if (!ctx) {
    throw new Error('useLocation must be used inside LocationProvider');
  }
  return ctx;
}

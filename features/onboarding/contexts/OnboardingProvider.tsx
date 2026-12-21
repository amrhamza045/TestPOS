import React, { createContext, useState, useContext, useMemo, ReactNode, useEffect } from 'react';
import { View, Text } from 'react-native';
import { keyValueRepository } from '../../../shared/repositories/KeyValueRepository';
import { LoggerFactory } from '../../../shared/services/logger/LoggerFactory';
import { setupProgressService } from '../services/SetupProgressService';

const logger = LoggerFactory.getInstance().createLogger('OnboardingProvider');

const ONBOARDING_STATUS_KEY = 'onboarding_status';

export interface OnboardingContextType {
  isOnboarded: boolean;
  setIsOnboarded: (status: boolean) => void;
}

export const OnboardingContext = createContext<OnboardingContextType | null>(null);

export const OnboardingProvider = ({ children }: Readonly<{ children: ReactNode }>) => {
  const [isOnboarded, setIsOnboardedState] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [tabLockError, setTabLockError] = useState(false);

  useEffect(() => {
    const checkOnboardingStatus = async () => {
      try {
        const status = await keyValueRepository.getItem(ONBOARDING_STATUS_KEY);
        if (status === 'completed') {
          setIsOnboardedState(true);
        }
        // Load setup progress so SetupProgressService cache is warm
        await setupProgressService.load();
      } catch (error) {
        const msg = error instanceof Error ? error.message : String(error);
        if (msg.includes('createSyncAccessHandle') || msg.includes('Access Handles')) {
          setTabLockError(true);
        }
        logger.error({ message: 'Failed to load onboarding status' }, error instanceof Error ? error : new Error(msg));
      } finally {
        setIsLoading(false);
      }
    };

    checkOnboardingStatus();
  }, []);

  const setIsOnboarded = async (status: boolean) => {
    try {
      await keyValueRepository.setItem(ONBOARDING_STATUS_KEY, status ? 'completed' : 'pending');
      setIsOnboardedState(status);
    } catch (error) {
      logger.error({ message: 'Failed to save onboarding status' }, error instanceof Error ? error : new Error(String(error)));
    }
  };

  const value = useMemo(
    () => ({
      isOnboarded,
      setIsOnboarded,
    }),
    [isOnboarded]
  );

  if (isLoading) {
    return null; // Or a loading spinner
  }

  if (tabLockError) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24 }}>
        <Text style={{ fontSize: 18, fontWeight: '600', textAlign: 'center', marginBottom: 8 }}>
          RetailPOS is already open in another tab
        </Text>
        <Text style={{ fontSize: 14, color: '#666', textAlign: 'center' }}>
          Close the other RetailPOS browser tab and reload this page to access your store database.
        </Text>
      </View>
    );
  }

  return <OnboardingContext.Provider value={value}>{children}</OnboardingContext.Provider>;
};

export const useOnboardingContext = (): OnboardingContextType => {
  const context = useContext(OnboardingContext);

  if (context === null) {
    throw new Error('useOnboardingContext must be used within OnboardingProvider');
  }

  return context;
};

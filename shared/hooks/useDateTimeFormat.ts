import { useCallback, useEffect, useState } from 'react';
import {
  DateTimePreferences,
  formatDate as formatDateValue,
  formatDateTime as formatDateTimeValue,
  formatTime as formatTimeValue,
  getDateTimePreferences,
  subscribeDateTimePreferences,
} from '../utils/dateTimeFormat';

export const useDateTimeFormat = () => {
  const [prefs, setPrefs] = useState<DateTimePreferences>(() => getDateTimePreferences());

  useEffect(() => {
    setPrefs(getDateTimePreferences());
    return subscribeDateTimePreferences(setPrefs);
  }, []);

  const formatDate = useCallback(
    (value: Date | number | string | null | undefined) => formatDateValue(value, prefs.dateFormat),
    [prefs.dateFormat]
  );

  const formatTime = useCallback(
    (value: Date | number | string | null | undefined) => formatTimeValue(value, prefs.timeFormat),
    [prefs.timeFormat]
  );

  const formatDateTime = useCallback((value: Date | number | string | null | undefined) => formatDateTimeValue(value, prefs), [prefs]);

  return {
    dateFormat: prefs.dateFormat,
    timeFormat: prefs.timeFormat,
    formatDate,
    formatTime,
    formatDateTime,
  };
};

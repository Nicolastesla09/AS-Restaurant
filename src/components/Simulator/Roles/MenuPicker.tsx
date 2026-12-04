import React from 'react';
import { OrderTray, type OrderTrayProps } from './OrderTray.tsx';

/** Kept as a thin wrapper for one milestone (v6 2.5): the HUDs now use the order tray. */
export const MenuPicker: React.FC<OrderTrayProps> = (props) => <OrderTray {...props} />;

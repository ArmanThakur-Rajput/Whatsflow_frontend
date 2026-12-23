import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { getStackScreenOptions } from './screenOptions';
import LoginScreen from '../screens/auth/LoginScreen';

const Stack = createNativeStackNavigator();

export default function AuthNavigator() {
  return (
    <Stack.Navigator screenOptions={getStackScreenOptions()}>
      <Stack.Screen name="Login" component={LoginScreen} />
    </Stack.Navigator>
  );
}

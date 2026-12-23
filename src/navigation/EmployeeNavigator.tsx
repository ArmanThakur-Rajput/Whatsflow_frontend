import React from 'react';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { getStackScreenOptions, getTabScreenOptions, modalLikeOptions } from './screenOptions';
import { renderTabBar } from '../components/common/FloatingTabBar';
import DashboardScreen from '../screens/employee/DashboardScreen';
import LeadListScreen from '../screens/employee/LeadListScreen';
import PreviousPendingScreen from '../screens/employee/PreviousPendingScreen';
import BookedLeadsScreen from '../screens/employee/BookedLeadsScreen';
import LeadDetailScreen from '../screens/employee/LeadDetailScreen';
import { WhatsAppChatScreen, withChat } from '../screens/whatsapp/WhatsAppScreens';
const LeadDetailWithChat = withChat(LeadDetailScreen);
import AddFollowUpScreen from '../screens/employee/AddFollowUpScreen';
import AddNoteScreen from '../screens/employee/AddNoteScreen';
import ProfileScreen from '../screens/employee/ProfileScreen';
import EditLeadScreen from '../screens/employee/EditLeadScreen';
import SidebarScreen from '../screens/common/SidebarScreen';
import EditProfileScreen from '../screens/common/EditProfileScreen';
import NotificationsScreen from '../screens/common/NotificationsScreen';
import ChangePasswordScreen from '../screens/common/ChangePasswordScreen';
import AboutScreen from '../screens/common/AboutScreen';
import TermsScreen from '../screens/common/TermsScreen';
import PrivacyScreen from '../screens/common/PrivacyScreen';
import HelpSupportScreen from '../screens/common/HelpSupportScreen';
import BookAppointmentScreen from '../screens/employee/BookAppointmentScreen';
import CustomFieldsScreen from '../screens/admin/CustomFieldsScreen';
import ThemePickerScreen from '../screens/common/ThemePickerScreen';
import LeadCardSettingsScreen from '../screens/common/LeadCardSettingsScreen';
import EmployeeArchiveScreen from '../screens/employee/EmployeeArchiveScreen';

const Tab = createBottomTabNavigator();
const Stack = createNativeStackNavigator();

function TabNavigator() {

  return (
    <Tab.Navigator
      detachInactiveScreens={false}
      tabBar={renderTabBar}
      screenOptions={getTabScreenOptions()}
    >
      <Tab.Screen name="Dashboard" component={DashboardScreen} />
      <Tab.Screen name="Leads" component={LeadListScreen} />
      <Tab.Screen name="Archive" component={EmployeeArchiveScreen} />
      <Tab.Screen name="Profile" component={ProfileScreen} />
    </Tab.Navigator>
  );
}

export default function EmployeeNavigator() {
  return (
    <Stack.Navigator screenOptions={getStackScreenOptions()}>
      <Stack.Screen name="Tabs" component={TabNavigator} />
      <Stack.Screen name="PreviousPendingLeads" component={PreviousPendingScreen} />
      <Stack.Screen name="BookedLeads" component={BookedLeadsScreen} />
      <Stack.Screen name="LeadDetail" component={LeadDetailWithChat} />
      <Stack.Screen name="WhatsAppChat" component={WhatsAppChatScreen} />
      <Stack.Screen name="AddFollowUp" component={AddFollowUpScreen} />
      <Stack.Screen name="AddNote" component={AddNoteScreen} />
      <Stack.Screen name="EditLead" component={EditLeadScreen} />
      <Stack.Screen name="BookAppointment" component={BookAppointmentScreen} />
      <Stack.Screen name="CustomFields" component={CustomFieldsScreen} />
      <Stack.Screen name="ThemePicker" component={ThemePickerScreen} />
      <Stack.Screen name="LeadCardSettings" component={LeadCardSettingsScreen} />
      <Stack.Screen name="Sidebar" component={SidebarScreen} />
      <Stack.Screen name="EditProfile" component={EditProfileScreen} />
      <Stack.Screen name="Notifications" component={NotificationsScreen} />
      <Stack.Screen name="ChangePassword" component={ChangePasswordScreen} />
      <Stack.Screen name="About" component={AboutScreen} />
      <Stack.Screen name="Terms" component={TermsScreen} />
      <Stack.Screen name="Privacy" component={PrivacyScreen} />
      <Stack.Screen name="HelpSupport" component={HelpSupportScreen} />
    </Stack.Navigator>
  );
}
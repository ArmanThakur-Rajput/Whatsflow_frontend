import React from 'react';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { getStackScreenOptions, getTabScreenOptions, modalLikeOptions } from './screenOptions';
import { renderTabBar } from '../components/common/FloatingTabBar';

// Admin Screens
import AdminDashboardScreen from '../screens/admin/AdminDashboardScreen';
import AdminLeadsScreen from '../screens/admin/AdminLeadsScreen';
import AdminEmployeesScreen from '../screens/admin/AdminEmployeesScreen';
import AdminProfileScreen from '../screens/admin/AdminProfileScreen';
import AddEmployeeScreen from '../screens/admin/AddEmployeeScreen';
import EmployeeDetailScreen from '../screens/admin/EmployeeDetailScreen';
import AdminLeadDetailScreen from '../screens/admin/AdminLeadDetailScreen';
import AssignLeadScreen from '../screens/admin/AssignLeadScreen';
import AppointmentsScreen from '../screens/admin/AppointmentsScreen';
import PerformanceDashboardScreen from '../screens/admin/PerformanceDashboardScreen';
import LeadArchiveScreen from '../screens/admin/LeadArchiveScreen';
import MonthlyLeadsScreen from '../screens/admin/MonthlyLeadsScreen';
import AdminScheduleScreen from '../screens/admin/AdminScheduleScreen';
import CustomFieldsScreen from '../screens/admin/CustomFieldsScreen';
import AddDataScreen from '../screens/admin/AddDataScreen';
import AdminPropertiesScreen from '../screens/admin/AdminPropertiesScreen';
// Agent Screen (replaces Properties)
import AgentScreen from '../screens/admin/AgentScreen';

// Properties screens
import PropertiesDashboardScreen from '../screens/admin/properties/PropertiesDashboardScreen';
import AddPropertyScreen from '../screens/admin/properties/AddPropertyScreen';
import ExplorePropertiesScreen from '../screens/admin/properties/ExplorePropertiesScreen';
import PropertyDetailScreen from '../screens/admin/properties/PropertyDetailScreen';
import PropertyMasterDataScreen from '../screens/admin/properties/PropertyMasterDataScreen';
import UploadPropertyPhotosScreen from '../screens/admin/properties/UploadPropertyPhotosScreen';

import { WhatsAppTabScreen, WhatsAppSettingsScreen, WhatsAppChatScreen, withChat } from '../screens/whatsapp/WhatsAppScreens';
const AdminLeadDetailWithChat = withChat(AdminLeadDetailScreen);

// Common Screens
import SidebarScreen from '../screens/common/SidebarScreen';
import EditProfileScreen from '../screens/common/EditProfileScreen';
import NotificationsScreen from '../screens/common/NotificationsScreen';
import ChangePasswordScreen from '../screens/common/ChangePasswordScreen';
import AboutScreen from '../screens/common/AboutScreen';
import TermsScreen from '../screens/common/TermsScreen';
import PrivacyScreen from '../screens/common/PrivacyScreen';
import HelpSupportScreen from '../screens/common/HelpSupportScreen';
import SendNotificationScreen from '../screens/admin/SendNotificationScreen';
import PropertyRequestsScreen from '../screens/admin/PropertyRequestsScreen';
import AdminVisitorsScreen from '../screens/admin/AdminVisitorsScreen';
import VisitCompleteScreen from '../screens/admin/VisitCompleteScreen';
import VisitRescheduleScreen from '../screens/admin/VisitRescheduleScreen';
import VisitCancelScreen from '../screens/admin/VisitCancelScreen';
import ThemePickerScreen from '../screens/common/ThemePickerScreen';
import LeadCardSettingsScreen from '../screens/common/LeadCardSettingsScreen';
import AddNoteScreen from '../screens/employee/AddNoteScreen';
import EditLeadScreen from '../screens/employee/EditLeadScreen';

const Tab = createBottomTabNavigator();
const Stack = createNativeStackNavigator();

function AdminTabs() {
  return (
    <Tab.Navigator
      detachInactiveScreens={false}
      tabBar={renderTabBar}
      screenOptions={getTabScreenOptions()}
    >
      <Tab.Screen name="AdminDashboard" component={AdminDashboardScreen} />
      <Tab.Screen name="AdminLeads" component={AdminLeadsScreen} />
      <Tab.Screen name="AdminWhatsApp" component={WhatsAppTabScreen} />
      <Tab.Screen name="AdminProperties" component={AdminPropertiesScreen} />
      <Tab.Screen name="AdminProfile" component={AdminProfileScreen} />
    </Tab.Navigator>
  );
}

export default function AdminNavigator() {
  return (
    <Stack.Navigator screenOptions={getStackScreenOptions()}>
      <Stack.Screen name="AdminTabs" component={AdminTabs} />
      {/* Leads */}
      <Stack.Screen name="AddEmployee" component={AddEmployeeScreen} />
      <Stack.Screen name="EmployeeDetail" component={EmployeeDetailScreen} />
      <Stack.Screen name="AdminLeadDetail" component={AdminLeadDetailWithChat} />
      <Stack.Screen name="AssignLead" component={AssignLeadScreen} />
      <Stack.Screen name="AdminPerformance" component={PerformanceDashboardScreen} />
      <Stack.Screen name="LeadArchive" component={LeadArchiveScreen} />
      <Stack.Screen name="MonthlyLeads" component={MonthlyLeadsScreen} />
      <Stack.Screen name="AddNote" component={AddNoteScreen} />
      <Stack.Screen name="EditLead" component={EditLeadScreen} />
      <Stack.Screen name="AdminSchedule" component={AdminScheduleScreen} />
      <Stack.Screen name="CustomFields" component={CustomFieldsScreen} />
      <Stack.Screen name="AddData" component={AddDataScreen} />
      {/* Appointments */}
      <Stack.Screen name="AdminAppointments" component={AppointmentsScreen} />
      {/* Properties */}
      <Stack.Screen name="PropertiesDashboard" component={PropertiesDashboardScreen} />
      <Stack.Screen name="AddProperty" component={AddPropertyScreen} />
      <Stack.Screen name="ExploreProperties" component={ExplorePropertiesScreen} />
      <Stack.Screen name="PropertyDetail" component={PropertyDetailScreen} />
      <Stack.Screen name="PropertyMasterData" component={PropertyMasterDataScreen} />
      <Stack.Screen name="UploadPropertyPhotos" component={UploadPropertyPhotosScreen} />
      <Stack.Screen name="AdminPropertiesList" component={AdminPropertiesScreen} />
      
      {/* Common */}
      <Stack.Screen name="RivaAI" component={AgentScreen} />
      <Stack.Screen name="WhatsAppSettings" component={WhatsAppSettingsScreen} />
      <Stack.Screen name="WhatsAppChat" component={WhatsAppChatScreen} />
      <Stack.Screen name="ThemePicker" component={ThemePickerScreen} />
      <Stack.Screen name="LeadCardSettings" component={LeadCardSettingsScreen} />
      <Stack.Screen name="Sidebar" component={SidebarScreen} />
      <Stack.Screen name="EditProfile" component={EditProfileScreen} />
      <Stack.Screen name="Notifications" component={NotificationsScreen} />
      <Stack.Screen name="SendNotification" component={SendNotificationScreen} />
      <Stack.Screen name="AdminVisitors" component={AdminVisitorsScreen} />
      <Stack.Screen name="VisitComplete" component={VisitCompleteScreen} />
      <Stack.Screen name="VisitReschedule" component={VisitRescheduleScreen} />
      <Stack.Screen name="VisitCancel" component={VisitCancelScreen} />
      <Stack.Screen name="AdminEmployees" component={AdminEmployeesScreen} />
      <Stack.Screen name="PropertyRequests" component={PropertyRequestsScreen} />
      <Stack.Screen name="ChangePassword" component={ChangePasswordScreen} />
      <Stack.Screen name="About" component={AboutScreen} />
      <Stack.Screen name="Terms" component={TermsScreen} />
      <Stack.Screen name="Privacy" component={PrivacyScreen} />
      <Stack.Screen name="HelpSupport" component={HelpSupportScreen} />
    </Stack.Navigator>
  );
}

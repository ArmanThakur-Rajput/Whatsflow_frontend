import React from 'react';
import {
    View, Text, StyleSheet, TouchableOpacity,
    ScrollView
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useAuthStore } from '../../store/authStore';
import { useNavigation } from '@react-navigation/native';
import { confirmDialog } from '../../utils/confirmDialog';
import { colors } from '../../theme/colors';
import { typography } from '../../theme/typography';
import { spacing } from '../../theme/spacing';

const MenuItem = ({
    icon, label, onPress, color, badge,
}: {
    icon: string; label: string; onPress: () => void; color?: string; badge?: string;
}) => (
    <TouchableOpacity style={styles.menuItem} onPress={onPress}>
        <View style={[styles.menuIcon, { backgroundColor: (color || colors.primary) + '15' }]}>
            <Ionicons name={icon as any} size={20} color={color || colors.primary} />
        </View>
        <Text style={[styles.menuLabel, color ? { color } : {}]}>{label}</Text>
        {badge ? (
            <View style={styles.badge}><Text style={styles.badgeText}>{badge}</Text></View>
        ) : null}
        <Ionicons name="chevron-forward" size={18} color={colors.textLight} />
    </TouchableOpacity>
);

export default function AdminProfileScreen() {
    const { user, logout } = useAuthStore();
    const navigation = useNavigation<any>();

    const handleLogout = () => {
        confirmDialog({
            title: 'Logout',
            message: 'Are you sure you want to logout?',
            confirmText: 'Logout',
            destructive: true,
            onConfirm: logout,
        });
    };

    return (
        <SafeAreaView style={styles.container} edges={['top']}>
            <ScrollView showsVerticalScrollIndicator={false}>
                <Text style={styles.pageTitle}>Settings</Text>

                {/* Profile */}
                <View style={styles.profileSection}>
                    <View style={styles.avatar}>
                        <Text style={styles.avatarText}>{user?.name?.charAt(0).toUpperCase()}</Text>
                    </View>
                    <Text style={styles.name}>{user?.name}</Text>
                    <Text style={styles.email}>{user?.email}</Text>
                    <View style={styles.adminBadge}>
                        <Ionicons name="shield-checkmark" size={14} color={colors.primary} />
                        <Text style={styles.adminText}>ADMIN</Text>
                    </View>
                </View>

                {/* Account */}
                <Text style={styles.sectionTitle}>Account</Text>
                <View style={styles.menuCard}>
                    <MenuItem icon="person-outline" label="Edit Profile" onPress={() => navigation.navigate('EditProfile')} />
                    <View style={styles.divider} />
                    <MenuItem icon="lock-closed-outline" label="Change Password" onPress={() => navigation.navigate('ChangePassword')} />
                    <MenuItem icon="logo-whatsapp" label="WhatsApp connector" onPress={() => navigation.navigate('WhatsAppSettings')} />
                    <MenuItem icon="sparkles-outline" label="Riva AI" onPress={() => navigation.navigate('RivaAI')} />
                    <View style={styles.divider} />
                    <MenuItem icon="paper-plane-outline" label="Send Notification" onPress={() => navigation.navigate('SendNotification')} />
                </View>

                {/* Employees */}
                <Text style={styles.sectionTitle}>Employees</Text>
                <View style={styles.menuCard}>
                    <MenuItem
                        icon="people-outline"
                        label="Manage Employees"
                        onPress={() => navigation.navigate('AdminEmployees')}
                    />
                    <View style={styles.divider} />
                    <MenuItem
                        icon="person-add-outline"
                        label="Add Employee"
                        onPress={() => navigation.navigate('AddEmployee')}
                    />
                </View>

                {/* Data Management */}
                <Text style={styles.sectionTitle}>Data Management</Text>
                <View style={styles.menuCard}>
                    <MenuItem
                        icon="cloud-upload-outline"
                        label="Add Data"
                        onPress={() => navigation.navigate('AddData')}
                    />
                    <View style={styles.divider} />
                    <MenuItem
                        icon="options-outline"
                        label="Custom Fields"
                        onPress={() => navigation.navigate('CustomFields')}
                    />
                    <View style={styles.divider} />
                    <MenuItem
                        icon="albums-outline"
                        label="Lead Data Card"
                        onPress={() => navigation.navigate('LeadCardSettings')}
                    />
                </View>

                {/* Appearance */}
                <Text style={styles.sectionTitle}>Appearance</Text>
                <View style={styles.menuCard}>
                    <MenuItem
                        icon="color-palette-outline"
                        label="App Theme"
                        onPress={() => navigation.navigate('ThemePicker')}
                    />
                </View>

                {/* More */}
                <Text style={styles.sectionTitle}>More</Text>
                <View style={styles.menuCard}>
                    <TouchableOpacity style={styles.menuItem} onPress={() => navigation.navigate('Sidebar')}>
                        <View style={[styles.menuIcon, { backgroundColor: colors.primaryLight }]}>
                            <Ionicons name="menu-outline" size={20} color={colors.primary} />
                        </View>
                        <Text style={styles.menuLabel}>More Options</Text>
                        <Ionicons name="chevron-forward" size={18} color={colors.textLight} />
                    </TouchableOpacity>
                </View>

                {/* Logout */}
                <TouchableOpacity style={styles.logoutBtn} onPress={handleLogout}>
                    <Ionicons name="log-out-outline" size={20} color={colors.error} />
                    <Text style={styles.logoutText}>Logout</Text>
                </TouchableOpacity>

                <View style={{ height: spacing.xxl }} />
            </ScrollView>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    pageTitle: {
        fontSize: typography.xxl, fontWeight: typography.bold, color: colors.textPrimary,
        paddingHorizontal: spacing.base, paddingTop: spacing.base, paddingBottom: spacing.sm,
    },
    sectionTitle: {
        fontSize: typography.xs, fontWeight: typography.bold,
        color: colors.textSecondary, letterSpacing: 1, textTransform: 'uppercase',
        paddingHorizontal: spacing.base, marginTop: spacing.md, marginBottom: spacing.xs,
    },
    profileSection: { alignItems: 'center', paddingVertical: spacing.xl, gap: spacing.sm },
    avatar: {
        width: 90, height: 90, borderRadius: 45,
        backgroundColor: colors.primaryLight, justifyContent: 'center', alignItems: 'center',
    },
    avatarText: { fontSize: typography.xxl, fontWeight: typography.bold, color: colors.primary },
    name: { fontSize: typography.xl, fontWeight: typography.bold, color: colors.textPrimary },
    email: { fontSize: typography.sm, color: colors.textSecondary },
    adminBadge: {
        flexDirection: 'row', alignItems: 'center', gap: spacing.xs,
        backgroundColor: colors.primaryLight, paddingHorizontal: spacing.md,
        paddingVertical: spacing.xs, borderRadius: 20,
    },
    adminText: { fontSize: typography.xs, fontWeight: typography.bold, color: colors.primary, letterSpacing: 1 },
    menuCard: {
        backgroundColor: colors.white, marginHorizontal: spacing.base,
        borderRadius: 16, overflow: 'hidden', elevation: 1,
        shadowColor: colors.shadow, shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.05, shadowRadius: 3,
    },
    menuItem: { flexDirection: 'row', alignItems: 'center', padding: spacing.base, gap: spacing.md },
    menuIcon: { width: 40, height: 40, borderRadius: 12, justifyContent: 'center', alignItems: 'center' },
    menuLabel: { flex: 1, fontSize: typography.base, fontWeight: typography.medium, color: colors.textPrimary },
    badge: {
        backgroundColor: colors.primary, borderRadius: 10,
        paddingHorizontal: spacing.sm, paddingVertical: 2, marginRight: spacing.xs,
    },
    badgeText: { fontSize: 10, fontWeight: typography.bold, color: colors.white },
    divider: { height: 1, backgroundColor: colors.borderLight, marginLeft: spacing.base + 40 + spacing.md },
    logoutBtn: {
        flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm,
        backgroundColor: '#FFF0F0', marginHorizontal: spacing.base,
        marginTop: spacing.md, padding: spacing.base, borderRadius: 14,
    },
    logoutText: { fontSize: typography.md, fontWeight: typography.semiBold, color: colors.error },
});

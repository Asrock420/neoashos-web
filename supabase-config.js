// ============================================================
// NEO ASHOS — Supabase Shared Config
// Version: 2.0 — Production Ready
// সব HTML ফাইল এই একটা ফাইল থেকে client নেবে
// Usage: <script src="supabase-config.js"></script>
// তারপর window.db ব্যবহার করো
// ============================================================

const _SUPA_URL = 'https://sgrwxyvgnahofdknbgon.supabase.co';
const _SUPA_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InNncnd4eXZnbmFob2Zka25iZ29uIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzM4MzQ1NzQsImV4cCI6MjA4OTQxMDU3NH0.YAKs8-qcF36-vFwZ-JHTgMExQHwNcdoFCQlv4MVA5d4';

window.db = window.supabase.createClient(_SUPA_URL, _SUPA_KEY);

// ─────────────────────────────────────────────
// Helper: current user এর profile পাওয়া
// SC-003 Fix: try-catch + error handling যোগ করা হয়েছে
// ─────────────────────────────────────────────
window.getCurrentProfile = async function () {
    try {
        const { data: { user }, error: userError } = await window.db.auth.getUser();

        if (userError || !user) {
            return null;
        }

        const { data, error } = await window.db
            .from('profiles')
            .select('*')
            .eq('id', user.id)
            .single();

        if (error) {
            console.error('Profile fetch error:', error.message);
            return null;
        }

        return data;

    } catch (e) {
        console.error('getCurrentProfile unexpected error:', e);
        return null;
    }
};

// ─────────────────────────────────────────────
// Helper: session check — না থাকলে login-এ পাঠাও
// ─────────────────────────────────────────────
window.requireAuth = async function () {
    try {
        const { data: { session }, error } = await window.db.auth.getSession();

        if (error || !session) {
            window.location.href = 'index.html';
            return null;
        }

        return session;

    } catch (e) {
        console.error('requireAuth error:', e);
        window.location.href = 'index.html';
        return null;
    }
};

// ─────────────────────────────────────────────
// Helper: Subscription status check
// SC-004 Fix: Trial/subscription check helper
// companies.subscription_status values:
//   pending_verification → email verify হয়নি
//   pending_plan         → plan select করেনি
//   trial                → trial চলছে
//   active               → paid subscription
//   expired              → trial/subscription শেষ
//   suspended            → admin suspended
// ─────────────────────────────────────────────
window.checkSubscription = async function () {
    try {
        const { data: { user } } = await window.db.auth.getUser();
        if (!user) return { allowed: false, status: 'not_logged_in' };

        // SC-006 FIX: is_owner column migration-এর আগে না থাকতে পারে।
        // Fallback: role === 'Chief System Architect' হলে owner বলে ধরা হবে।
        const { data: profile, error: profileError } = await window.db
            .from('profiles')
            .select('company_id, role, is_owner')
            .eq('id', user.id)
            .single();

        if (profileError || !profile) {
            return { allowed: false, status: 'no_profile' };
        }

        // SC-005 FIX: status ও subscription_status দুটোই select করা হচ্ছে।
        // Migration-এর আগে subscription_status null থাকবে, status দিয়ে fallback হবে।
        const { data: company, error: compError } = await window.db
            .from('companies')
            .select('subscription_status, trial_end_date, status, company_name')
            .eq('id', profile.company_id)
            .single();

        if (compError || !company) {
            return { allowed: false, status: 'no_company' };
        }

        // SC-005 FIX: subscription_status column migration-এর আগে না থাকলে
        // companies.status column দিয়ে fallback করা হচ্ছে।
        // Migration-এর পরে subscription_status সরাসরি কাজ করবে।
        const status = company.subscription_status || company.status || 'pending_verification';

        // Trial expired হলে date-ও check করো
        if (status === 'trial' && company.trial_end_date) {
            const endDate = new Date(company.trial_end_date);
            const today   = new Date();
            today.setHours(0, 0, 0, 0);

            if (endDate < today) {
                return {
                    allowed:      false,
                    status:       'expired',
                    company_name: company.company_name,
                    trial_end:    company.trial_end_date
                };
            }
        }

        // allowed statuses
        const allowedStatuses = ['trial', 'active'];

        return {
            allowed:      allowedStatuses.includes(status),
            status:       status,
            company_name: company.company_name,
            trial_end:    company.trial_end_date || null,
            role:         profile.role,
            // SC-006 FIX: is_owner column না থাকলে role দিয়ে check
            is_owner:     profile.is_owner || (profile.role === 'Chief System Architect') || false
        };

    } catch (e) {
        console.error('checkSubscription error:', e);
        return { allowed: false, status: 'error' };
    }
};

// ─────────────────────────────────────────────
// Helper: Toast notification (একটাই instance)
// ─────────────────────────────────────────────
window.showToast = function (msg, type = 'success') {
    let toast = document.getElementById('_neo_toast');

    if (!toast) {
        toast = document.createElement('div');
        toast.id = '_neo_toast';
        toast.style.cssText = `
            visibility: hidden;
            position: fixed;
            top: 20px;
            left: 50%;
            transform: translateX(-50%);
            padding: 12px 25px;
            border-radius: 8px;
            z-index: 9999;
            font-family: 'Segoe UI', sans-serif;
            font-size: 14px;
            font-weight: 600;
            transition: opacity 0.3s ease;
            box-shadow: 0 4px 20px rgba(0, 0, 0, 0.3);
            max-width: 90vw;
            text-align: center;
        `;
        document.body.appendChild(toast);
    }

    const colors = {
        success: { bg: 'rgba(7, 43, 103, 0.95)',   color: '#4ade80' },
        error:   { bg: 'rgba(139, 0, 0, 0.95)',    color: '#fca5a5' },
        warning: { bg: 'rgba(120, 80, 0, 0.95)',   color: '#fcd34d' },
        info:    { bg: 'rgba(10, 50, 100, 0.95)',  color: '#93c5fd' },
        trial:   { bg: 'rgba(245, 158, 11, 0.95)', color: '#ffffff' },
    };

    const c = colors[type] || colors.success;
    toast.style.background  = c.bg;
    toast.style.color       = c.color;
    toast.innerText         = msg;
    toast.style.visibility  = 'visible';
    toast.style.opacity     = '1';

    clearTimeout(window._neoToastTimer);

    window._neoToastTimer = setTimeout(() => {
        toast.style.opacity = '0';
        setTimeout(() => {
            toast.style.visibility = 'hidden';
        }, 300);
    }, 3500);
};

// ─────────────────────────────────────────────
// Helper: Logout
// SC-002 Fix: localStorage.clear() এর বদলে
// শুধু Neo AshOS keys manually clear করা হচ্ছে
// ─────────────────────────────────────────────
window.divineLogout = async function () {
    try {
        await window.db.auth.signOut();
    } catch (e) {
        console.error('Sign out error:', e);
    }

    // শুধু Neo AshOS-এর নিজস্ব keys clear করো
    const neoKeys = [
        'company_id',
        'user_name',
        'user_role',
        'pending_company_id',
        'pending_owner_email',
        'selected_plan'
    ];

    neoKeys.forEach(key => localStorage.removeItem(key));

    // Admin session clear
    sessionStorage.removeItem('divine_admin_unlocked');

    window.location.href = 'index.html';
};

// ─────────────────────────────────────────────
// Helper: Trial banner দেখানো
// dashboard.html load হলে call করো
// ─────────────────────────────────────────────
window.showTrialBanner = function (trialEndDate) {
    if (!trialEndDate) return;

    const end    = new Date(trialEndDate);
    const today  = new Date();
    const diffMs = end - today;
    const days   = Math.ceil(diffMs / (1000 * 60 * 60 * 24));

    if (days > 7) return; // ৭ দিনের বেশি থাকলে banner দেখাবে না

    let banner = document.getElementById('_trial_banner');
    if (!banner) {
        banner = document.createElement('div');
        banner.id = '_trial_banner';
        banner.style.cssText = `
            position: fixed;
            bottom: 0;
            left: 0;
            right: 0;
            background: linear-gradient(135deg, #F59E0B, #D97706);
            color: white;
            text-align: center;
            padding: 10px 20px;
            font-size: 13px;
            font-weight: 700;
            z-index: 8888;
            display: flex;
            align-items: center;
            justify-content: center;
            gap: 12px;
        `;
        document.body.appendChild(banner);
    }

    if (days <= 0) {
        banner.innerHTML = `
            ⚠️ Your free trial has expired. 
            <a href="packages.html" style="color:white; text-decoration:underline; margin-left:8px;">
                Upgrade Now →
            </a>
        `;
    } else {
        banner.innerHTML = `
            ⏰ Your free trial expires in <strong>${days} day${days > 1 ? 's' : ''}</strong>. 
            <a href="packages.html" style="color:white; text-decoration:underline; margin-left:8px;">
                Upgrade Plan →
            </a>
            <span style="cursor:pointer; margin-left:12px; opacity:0.7;" 
                  onclick="document.getElementById('_trial_banner').style.display='none'">✕</span>
        `;
    }
};
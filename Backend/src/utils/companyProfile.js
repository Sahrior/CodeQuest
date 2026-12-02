const COMPANY_SIZES = ["1-10", "11-50", "51-200", "201-500", "501-1000", "1000+"];

const MAX_ITEMS = 12;

const PROFILE_SELECT = `
    c.company_id AS id, c.company_name AS name, c.email, c.is_verified,
    (c.verification_doc_url IS NOT NULL) AS has_document, c.created_at,
    p.logo_url, p.tagline, p.short_intro, p.description, p.mission, p.vision, p.story,
    p.website, p.industry, p.company_size, p.headquarters, p.founded_year,
    p.tech_stack, p.culture, p.benefits, p.is_public,
    p.core_values, p.services, p.team_members, p.achievements, p.testimonials, p.why_choose_us,
    p.contact_email, p.contact_phone, p.linkedin_url, p.github_url, p.twitter_url
`;

const parseList = (value) => {
    if (Array.isArray(value)) return value;

    if (typeof value === "string") {
        try {
            const parsed = JSON.parse(value);
            return Array.isArray(parsed) ? parsed : [];
        } catch {
            return [];
        }
    }

    return [];
};

const splitList = (value) =>
    typeof value === "string"
        ? value
              .split(",")
              .map((item) => item.trim())
              .filter(Boolean)
        : [];

const formatProfile = (row) => ({
    id: row.id,
    name: row.name,
    email: row.email,
    is_verified: Boolean(row.is_verified),
    has_document: Boolean(row.has_document),
    joined: row.created_at,
    logo_url: row.logo_url,
    tagline: row.tagline,
    short_intro: row.short_intro,
    description: row.description,
    mission: row.mission,
    vision: row.vision,
    story: row.story,
    website: row.website,
    industry: row.industry,
    company_size: row.company_size,
    headquarters: row.headquarters,
    founded_year: row.founded_year,
    tech_stack: splitList(row.tech_stack),
    culture: row.culture,
    benefits: row.benefits,
    is_public: row.is_public === null || row.is_public === undefined ? true : Boolean(row.is_public),
    core_values: parseList(row.core_values),
    services: parseList(row.services),
    team_members: parseList(row.team_members),
    achievements: parseList(row.achievements),
    testimonials: parseList(row.testimonials),
    why_choose_us: parseList(row.why_choose_us),
    contact_email: row.contact_email,
    contact_phone: row.contact_phone,
    linkedin_url: row.linkedin_url,
    github_url: row.github_url,
    twitter_url: row.twitter_url,
});

const completenessOf = (profile) => {
    const checks = [
        ["Upload your company logo", Boolean(profile.logo_url)],
        ["Add a tagline", Boolean(profile.tagline)],
        ["Write the about section", Boolean(profile.description)],
        ["Add your mission and vision", Boolean(profile.mission && profile.vision)],
        ["Add at least one service", profile.services.length > 0],
        ["Add a team member", profile.team_members.length > 0],
        ["Add your location and company size", Boolean(profile.headquarters && profile.company_size)],
        [
            "Add contact details",
            Boolean(profile.contact_email || profile.contact_phone || profile.website),
        ],
        ["Upload your verification document", profile.has_document],
    ];

    const done = checks.filter((check) => check[1]).length;

    return {
        percent: Math.round((done / checks.length) * 100),
        missing: checks.filter((check) => !check[1]).map((check) => check[0]),
    };
};

const cleanText = (value) => (typeof value === "string" ? value.trim() : "");

const orNull = (text) => (text === "" ? null : text);

const limitedText = (value, max, field, errors) => {
    const text = cleanText(value);
    if (text.length > max) errors[field] = `Please keep this under ${max} characters`;
    return orNull(text);
};

const cleanUrl = (value, field, errors) => {
    const text = cleanText(value);
    if (!text) return null;

    try {
        const url = new URL(text);
        if (!["http:", "https:"].includes(url.protocol) || text.length > 255) throw new Error("bad url");
        return text;
    } catch {
        errors[field] = "Enter a valid link starting with http:// or https://";
        return null;
    }
};

const cleanStringList = (value, field, errors, maxItems, maxLength) => {
    if (value === undefined || value === null) return [];

    if (!Array.isArray(value)) {
        errors[field] = "Invalid list";
        return [];
    }

    const seen = new Set();
    const result = [];

    for (const item of value) {
        const text = cleanText(item);
        if (!text) continue;

        if (text.length > maxLength) {
            errors[field] = `Each item can be at most ${maxLength} characters`;
            return [];
        }

        const key = text.toLowerCase();
        if (!seen.has(key)) {
            seen.add(key);
            result.push(text);
        }
    }

    if (result.length > maxItems) errors[field] = `You can add at most ${maxItems} items`;

    return result;
};

const cleanObjectList = (value, field, errors, { fields, required, numbers = {} }) => {
    if (value === undefined || value === null) return [];

    if (!Array.isArray(value)) {
        errors[field] = "Invalid list";
        return [];
    }

    if (value.length > MAX_ITEMS) {
        errors[field] = `You can add at most ${MAX_ITEMS} items`;
        return [];
    }

    const result = [];

    value.forEach((item, index) => {
        const clean = {};
        let hasContent = false;

        Object.entries(fields).forEach(([key, max]) => {
            const text = cleanText(item && item[key]);

            if (text.length > max) {
                errors[`${field}.${index}.${key}`] = `Keep this under ${max} characters`;
            }

            clean[key] = text;
            if (text && key !== "icon") hasContent = true;
        });

        if (!hasContent) return;

        Object.entries(numbers).forEach(([key, [min, max, fallback]]) => {
            const number = Math.round(Number(item && item[key]));
            clean[key] = Number.isFinite(number) ? Math.min(max, Math.max(min, number)) : fallback;
        });

        required.forEach((key) => {
            if (!clean[key]) errors[`${field}.${index}.${key}`] = "This field is required";
        });

        result.push(clean);
    });

    return result;
};

const listOrNull = (list) => (list.length > 0 ? JSON.stringify(list) : null);

const validateProfile = (body) => {
    const errors = {};

    const name = cleanText(body.name);
    if (name.length < 2 || name.length > 150) {
        errors.name = "Company name must be between 2 and 150 characters";
    }

    const size = cleanText(body.company_size);
    if (size && !COMPANY_SIZES.includes(size)) {
        errors.company_size = "Choose one of the listed sizes";
    }

    let foundedYear = null;
    const rawYear = cleanText(String(body.founded_year ?? ""));
    if (rawYear) {
        const year = Number(rawYear);
        if (!Number.isInteger(year) || year < 1800 || year > new Date().getFullYear()) {
            errors.founded_year = `Enter a year between 1800 and ${new Date().getFullYear()}`;
        } else {
            foundedYear = year;
        }
    }

    const contactEmail = cleanText(body.contact_email);
    if (contactEmail && (contactEmail.length > 150 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail))) {
        errors.contact_email = "Enter a valid email address";
    }

    const phone = cleanText(body.contact_phone);
    if (!/^[0-9+\-() ]{0,30}$/.test(phone)) {
        errors.contact_phone = "Use digits, spaces, + - ( ) only";
    }

    const techStack = cleanStringList(body.tech_stack, "tech_stack", errors, 20, 40);
    if (techStack.join(", ").length > 500) errors.tech_stack = "That list is too long";

    const values = {
        name,
        tagline: limitedText(body.tagline, 200, "tagline", errors),
        short_intro: limitedText(body.short_intro, 500, "short_intro", errors),
        description: limitedText(body.description, 3000, "description", errors),
        mission: limitedText(body.mission, 1000, "mission", errors),
        vision: limitedText(body.vision, 1000, "vision", errors),
        story: limitedText(body.story, 3000, "story", errors),
        website: cleanUrl(body.website, "website", errors),
        industry: limitedText(body.industry, 100, "industry", errors),
        company_size: orNull(size),
        headquarters: limitedText(body.headquarters, 150, "headquarters", errors),
        founded_year: foundedYear,
        tech_stack: techStack.length > 0 ? techStack.join(", ") : null,
        culture: limitedText(body.culture, 2000, "culture", errors),
        benefits: limitedText(body.benefits, 2000, "benefits", errors),
        contact_email: orNull(contactEmail),
        contact_phone: orNull(phone),
        linkedin_url: cleanUrl(body.linkedin_url, "linkedin_url", errors),
        github_url: cleanUrl(body.github_url, "github_url", errors),
        twitter_url: cleanUrl(body.twitter_url, "twitter_url", errors),
        is_public: body.is_public !== false,
        core_values: listOrNull(cleanStringList(body.core_values, "core_values", errors, MAX_ITEMS, 120)),
        why_choose_us: listOrNull(cleanStringList(body.why_choose_us, "why_choose_us", errors, MAX_ITEMS, 120)),
        services: listOrNull(
            cleanObjectList(body.services, "services", errors, {
                fields: { icon: 8, title: 80, description: 300, requirements: 1000 },
                required: ["title"],
            })
        ),
        team_members: listOrNull(
            cleanObjectList(body.team_members, "team_members", errors, {
                fields: { icon: 8, position: 80, name: 100, title: 120, bio: 500 },
                required: ["name"],
            })
        ),
        achievements: listOrNull(
            cleanObjectList(body.achievements, "achievements", errors, {
                fields: { icon: 8, text: 120 },
                required: ["text"],
            })
        ),
        testimonials: listOrNull(
            cleanObjectList(body.testimonials, "testimonials", errors, {
                fields: { quote: 500, author: 100, role: 120 },
                required: ["quote", "author"],
                numbers: { rating: [1, 5, 5] },
            })
        ),
    };

    return { errors, values };
};

module.exports = {
    COMPANY_SIZES,
    PROFILE_SELECT,
    formatProfile,
    completenessOf,
    validateProfile,
};
export const theme = {
    colors: {
        background: "#F6F7FB",
        surface: "#FFFFFF",
        primary: "#2F6BEB",
        primaryPressed: "#2458C8",
        primarySoft: "#E8F0FF",

        text: "#101828",
        muted: "#667085",
        border: "#E4E7EC",

        success: "#008A70",
        successSoft: "#E5F7F2",

        danger: "#D92D20",
        dangerSoft: "#FEECEB",

        warning: "#E85D04",
        warningSoft: "#FFF1E8",
    },

    spacing: {
        xs: 4,
        sm: 8,
        md: 12,
        lg: 16,
        xl: 24,
        xxl: 32,
    },

    radius: {
        sm: 8,
        md: 12,
        lg: 16,
        pill: 999,
    },

    fontSize: {
        caption: 12,
        small: 14,
        body: 16,
        heading: 20,
        title: 28,
    },
} as const;
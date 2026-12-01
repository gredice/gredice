export type FeatureFlagOverrideRow = {
    key: string;
    description?: string;
    effectiveLabel: string;
    selectedValue: string;
    options: { value: string; label: string }[];
};

export type FeatureFlagOverrideResult = {
    message: string;
    success: boolean;
} | null;

export type FeatureFlagOverrideAction = (
    previousState: FeatureFlagOverrideResult,
    formData: FormData,
) => Promise<FeatureFlagOverrideResult>;

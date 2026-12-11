/**
 * The one screen left in CineStream's first format, for apps that cannot draw
 * Blueprint screens. It uses only node types and fields that those apps know.
 */
import { APP_TITLE } from './shared';

interface ToolbarTitle {
    type: "toolbar_title";
    text_content: string;
    alignment: "start" | "center";
    style: "headline";
}

interface Text {
    type: "text";
    text_content: string;
}

export interface UpdateRequiredScreen {
    type: "screen";
    screen_id: "update_required";
    toolbar: { type: "app_bar"; title: ToolbarTitle; actions: [] };
    body: { type: "column"; children: [ToolbarTitle, Text] };
}

function title(content: string, alignment: ToolbarTitle["alignment"]): ToolbarTitle {
    return { type: "toolbar_title", text_content: content, alignment, style: "headline" };
}

export function buildUpdateRequiredScreen(): UpdateRequiredScreen {
    return {
        type: "screen",
        screen_id: "update_required",
        toolbar: { type: "app_bar", title: title(APP_TITLE, "start"), actions: [] },
        body: {
            type: "column",
            children: [
                // The app's column cannot centre or embolden a `text`; a toolbar title does both.
                title("Update required", "center"),
                {
                    type: "text",
                    text_content: "This version of CineStream is no longer supported. Update the app to keep watching.",
                },
            ],
        },
    };
}

import { HStack, VStack } from "@expo/ui/swift-ui";
import { foregroundStyle, frame } from "@expo/ui/swift-ui/modifiers";
import { Image } from "react-native";
import { Text } from "@/components/native/swift-ui/text";
import { Badge } from "@/components/ui/badge";
import { RNHostView } from "@/components/ui/host";
import { Icon, Icons } from "@/components/ui/icon";
import { STATUS_COLOR } from "@/features/manga/components/manga-card/constants";
import type { MangaDetail } from "@/features/manga/utils/to-detail";
import { Titles } from "../titles";
import { metaLines } from "./utils";

const SECONDARY = foregroundStyle("secondary");
const LOGO = { width: 12, height: 12 };

export function Meta({ manga }: { manga: MangaDetail }) {
  const { titles, state, source, kind, country } = metaLines(manga);

  return (
    <VStack alignment="leading" spacing={8}>
      {!!manga.author && (
        <HStack spacing={8}>
          <Icon name={Icons.person} size={12} muted />
          <Text textStyle="subheadline" weight="medium">
            {manga.author}
          </Text>
        </HStack>
      )}

      {!!state && (
        <HStack spacing={8}>
          {manga.status ? (
            // The icon column's width, so the dot lines up with them.
            <VStack modifiers={[frame({ width: 12 })]}>
              <Badge color={STATUS_COLOR[manga.status]} />
            </VStack>
          ) : (
            <Icon name={Icons.calendar} size={12} muted />
          )}
          <Text textStyle="subheadline" modifiers={[SECONDARY]}>
            {state}
          </Text>
        </HStack>
      )}

      {!!source && (
        <HStack spacing={8}>
          {source.logo ? (
            <RNHostView matchContents>
              <Image source={source.logo} style={LOGO} />
            </RNHostView>
          ) : (
            <Icon name={Icons.device} size={12} muted />
          )}
          <Text textStyle="subheadline" modifiers={[SECONDARY]}>
            {source.name}
          </Text>
        </HStack>
      )}

      {!!kind && (
        <HStack spacing={8}>
          <Icon name={Icons.tag} size={12} muted />
          <Text textStyle="subheadline" modifiers={[SECONDARY]}>
            {kind}
          </Text>
        </HStack>
      )}

      {!!country && (
        <HStack spacing={8}>
          <Icon name={Icons.country} size={12} muted />
          <Text textStyle="subheadline" modifiers={[SECONDARY]}>
            {country}
          </Text>
        </HStack>
      )}

      <Titles titles={titles} />
    </VStack>
  );
}

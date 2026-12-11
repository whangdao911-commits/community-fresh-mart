export interface IMapProvider {
  validateCommunityAddress(communityName: string, detailAddress: string): Promise<{
    withinDeliveryRange: boolean;
    estimatedMinutes: number;
  }>;
}

export class MockMapProvider implements IMapProvider {
  async validateCommunityAddress(communityName: string, detailAddress: string) {
    console.log(
      JSON.stringify({
        event: 'mock_map_address_check',
        communityName,
        detailAddress,
      }),
    );
    return {
      withinDeliveryRange: true,
      estimatedMinutes: 35,
    };
  }
}

export const mapProvider: IMapProvider = new MockMapProvider();

import { Controller, Get } from '@nestjs/common';
import { getSyntheticSaasCatalog, type SyntheticSaasCatalog } from '@gym-erp/contracts';

/** API-011 synthetic preview only. No write routes or commercial plan authority. */
@Controller('api/v1/onboarding')
export class SyntheticSaasCatalogController {
  @Get('saas-plans')
  public readPreview(): SyntheticSaasCatalog {
    return getSyntheticSaasCatalog();
  }
}

import {
  Body,
  Controller,
  Delete,
  Get,
  HttpStatus,
  Param,
  Post,
  Query,
  Req,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Response } from 'express';
import { ApiBearerAuth } from '@nestjs/swagger';
import * as swagger from '@nestjs/swagger';
import { openApiResponse } from 'src/common/decorator/open-api.decorator';
import { Roles } from 'src/common/decorator/roles.decorator';
import {
  ApiPaginationQuery,
  PaginationQuery,
} from 'src/common/decorator/pagination-query.decorator';
import {
  ApiSortingQuery,
  SortingQuery,
} from 'src/common/decorator/sorting-query.decorator';
import { PaginationData, SortingDecoratorOptions } from 'src/common/pagination/types';
import { sendCaughtError } from 'src/common/utils/caught-error.util';
import { IRequest } from 'src/interface/request/request.interface';
import {
  AdjustPosStockDto,
  CreatePosCategoryDto,
  CreatePosProductDto,
  CreatePosStockEntryDto,
  FetchPosProductsDto,
  UpdatePosCategoryDto,
  UpdatePosProductDto,
} from 'src/dto/pos/posCatalog.dto';
import { EPosProductType } from 'src/generated/prisma/client';
import { PosCatalogService } from './pos-catalog.service';
import { PosProductStatsService } from './pos-product-stats.service';
import { validateBody } from './pos.utils';
import { validateImgOnly, assertValidImageFile } from 'src/common/validators/file.validator';

const PRODUCT_SORTING_OPTIONS: SortingDecoratorOptions = {
  allowedFields: ['name', 'price', 'stockQty', 'minStock', 'createdAt'],
  defaultSort: 'name',
};

@swagger.ApiTags('pos-catalog-backoffice')
@Controller('backoffice/pos')
@Roles({ roles: ['ADMIN', 'USER'] })
@ApiBearerAuth('Authorization')
@openApiResponse(
  { status: HttpStatus.OK, description: 'OK' },
  { status: HttpStatus.CREATED, description: 'CREATED' },
  { status: HttpStatus.NOT_FOUND, description: 'NOT_FOUND' },
  { status: HttpStatus.BAD_REQUEST, description: 'BAD_REQUEST' },
  { status: HttpStatus.INTERNAL_SERVER_ERROR, description: 'INTERNAL_SERVER_ERROR' },
)
export class PosCatalogController {
  constructor(
    private readonly catalogService: PosCatalogService,
    private readonly productStatsService: PosProductStatsService,
  ) {}

  @Get('categories')
  @swagger.ApiOperation({ summary: 'List POS categories' })
  async listCategories(@Res() res: Response) {
    try {
      const data = await this.catalogService.listCategories();
      return res.status(HttpStatus.OK).json({ statusCode: HttpStatus.OK, data });
    } catch (error: unknown) {
      return sendCaughtError(res, error);
    }
  }

  @Post('categories')
  @Roles({ roles: ['ADMIN'] })
  @swagger.ApiOperation({ summary: 'Create a POS category' })
  async createCategory(
    @Res() res: Response,
    @Req() req: IRequest,
    @Body() body: CreatePosCategoryDto,
  ) {
    try {
      const dto = await validateBody(CreatePosCategoryDto, body, res);
      if (!dto) return;
      const data = await this.catalogService.createCategory(dto, req.user?.id);
      return res.status(HttpStatus.CREATED).json({ statusCode: HttpStatus.CREATED, data });
    } catch (error: unknown) {
      return sendCaughtError(res, error);
    }
  }

  @Post('categories/:id')
  @Roles({ roles: ['ADMIN'] })
  @swagger.ApiOperation({ summary: 'Update a POS category' })
  async updateCategory(
    @Res() res: Response,
    @Req() req: IRequest,
    @Param('id') id: string,
    @Body() body: UpdatePosCategoryDto,
  ) {
    try {
      const dto = await validateBody(UpdatePosCategoryDto, body, res);
      if (!dto) return;
      const data = await this.catalogService.updateCategory(id, dto, req.user?.id);
      return res.status(HttpStatus.OK).json({ statusCode: HttpStatus.OK, data });
    } catch (error: unknown) {
      return sendCaughtError(res, error);
    }
  }

  @Delete('categories/:id')
  @Roles({ roles: ['ADMIN'] })
  @swagger.ApiOperation({ summary: 'Delete a POS category' })
  async deleteCategory(@Res() res: Response, @Req() req: IRequest, @Param('id') id: string) {
    try {
      const data = await this.catalogService.deleteCategory(id, req.user?.id);
      return res.status(HttpStatus.OK).json({ statusCode: HttpStatus.OK, data });
    } catch (error: unknown) {
      return sendCaughtError(res, error);
    }
  }

  @Get('products/list')
  @Roles({ roles: ['ADMIN'] })
  @swagger.ApiOperation({ summary: 'List POS products (paginated)' })
  @ApiPaginationQuery({ defaultPage: 1, defaultPerPage: 10, maxPerPage: 100 })
  @ApiSortingQuery(PRODUCT_SORTING_OPTIONS)
  async listProducts(
    @Res() res: Response,
    @Query() query: FetchPosProductsDto,
    @PaginationQuery({ defaultPage: 1, defaultPerPage: 10, maxPerPage: 100 })
    pagination: PaginationData,
    @SortingQuery(PRODUCT_SORTING_OPTIONS) orderBy: Record<string, unknown>[],
  ) {
    try {
      const data = await this.catalogService.listProducts(query, pagination, orderBy);
      return res.status(HttpStatus.OK).json({ statusCode: HttpStatus.OK, data });
    } catch (error: unknown) {
      return sendCaughtError(res, error);
    }
  }

  @Get('products/available')
  @swagger.ApiOperation({ summary: 'Products available on the register' })
  async listAvailableProducts(@Res() res: Response) {
    try {
      const data = await this.catalogService.listAvailableProducts();
      return res.status(HttpStatus.OK).json({ statusCode: HttpStatus.OK, data });
    } catch (error: unknown) {
      return sendCaughtError(res, error);
    }
  }

  @Get('products/inventory')
  @Roles({ roles: ['ADMIN'] })
  @swagger.ApiOperation({ summary: 'List all products for inventory export' })
  async listProductsForInventory(
    @Res() res: Response,
    @Query() query: FetchPosProductsDto,
  ) {
    try {
      const data = await this.catalogService.listAllProductsForInventory(query);
      return res.status(HttpStatus.OK).json({ statusCode: HttpStatus.OK, data });
    } catch (error: unknown) {
      return sendCaughtError(res, error);
    }
  }

  @Get('products/stats')
  @Roles({ roles: ['ADMIN'] })
  @swagger.ApiOperation({ summary: 'Units sold, revenue and margin for a list of products (ids=comma separated)' })
  async productsStats(
    @Res() res: Response,
    @Query('ids') ids?: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    try {
      const data = await this.productStatsService.getProductsStats(ids, { startDate, endDate });
      return res.status(HttpStatus.OK).json({ statusCode: HttpStatus.OK, data });
    } catch (error: unknown) {
      return sendCaughtError(res, error);
    }
  }

  @Get('products/stats/aggregate')
  @Roles({ roles: ['ADMIN'] })
  @swagger.ApiOperation({ summary: 'Aggregate sales, margin, trend, purchases and stock of a category' })
  async productsStatsAggregate(
    @Res() res: Response,
    @Query('categoryId') categoryId?: string,
    @Query('type') type?: EPosProductType,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    try {
      const data = await this.productStatsService.getCatalogStats({ startDate, endDate }, categoryId, type);
      return res.status(HttpStatus.OK).json({ statusCode: HttpStatus.OK, data });
    } catch (error: unknown) {
      return sendCaughtError(res, error);
    }
  }

  @Get('products/low-stock')
  @swagger.ApiOperation({ summary: 'List low-stock products for alerts' })
  async getLowStockProducts(
    @Res() res: Response,
    @Query('limit') limit?: string,
  ) {
    try {
      const parsedLimit = limit ? Number(limit) : 10;
      const data = await this.catalogService.getLowStockProducts(
        Number.isFinite(parsedLimit) && parsedLimit > 0 ? parsedLimit : 10,
      );
      return res.status(HttpStatus.OK).json({ statusCode: HttpStatus.OK, data });
    } catch (error: unknown) {
      return sendCaughtError(res, error);
    }
  }

  @Post('products/upload')
  @Roles({ roles: ['ADMIN'] })
  @swagger.ApiOperation({ summary: 'Upload a POS product image' })
  @swagger.ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('file', validateImgOnly))
  async uploadProductImage(
    @Res() res: Response,
    @UploadedFile() file: Express.Multer.File,
  ) {
    try {
      assertValidImageFile(file);
      const relativePath = await this.catalogService.uploadImage('pos-products', file);
      return res.status(HttpStatus.CREATED).json({
        statusCode: HttpStatus.CREATED,
        data: { url: relativePath, filename: file.originalname },
      });
    } catch (error: unknown) {
      return sendCaughtError(res, error);
    }
  }

  @Post('upload')
  @Roles({ roles: ['ADMIN'] })
  @swagger.ApiOperation({ summary: 'Upload a POS product or category image' })
  @swagger.ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('file', validateImgOnly))
  async uploadPosImage(
    @Res() res: Response,
    @UploadedFile() file: Express.Multer.File,
    @Query('type') type?: string,
  ) {
    try {
      assertValidImageFile(file);
      const categoryType = type === 'category' ? 'pos-categories' : 'pos-products';
      const relativePath = await this.catalogService.uploadImage(categoryType, file);
      return res.status(HttpStatus.CREATED).json({
        statusCode: HttpStatus.CREATED,
        data: { url: relativePath, filename: file.originalname },
      });
    } catch (error: unknown) {
      return sendCaughtError(res, error);
    }
  }

  @Post('products')
  @Roles({ roles: ['ADMIN'] })
  @swagger.ApiOperation({ summary: 'Create a POS product' })
  async createProduct(
    @Res() res: Response,
    @Req() req: IRequest,
    @Body() body: CreatePosProductDto,
  ) {
    try {
      const dto = await validateBody(CreatePosProductDto, body, res);
      if (!dto) return;
      const data = await this.catalogService.createProduct(dto, req.user?.id);
      return res.status(HttpStatus.CREATED).json({ statusCode: HttpStatus.CREATED, data });
    } catch (error: unknown) {
      return sendCaughtError(res, error);
    }
  }

  @Get('products/:id/stats')
  @Roles({ roles: ['ADMIN'] })
  @swagger.ApiOperation({ summary: 'Sales, margin (frozen sale costs), trend, purchases and stock of a product' })
  async productStats(
    @Res() res: Response,
    @Param('id') id: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    try {
      const data = await this.productStatsService.getProductStats(id, { startDate, endDate });
      return res.status(HttpStatus.OK).json({ statusCode: HttpStatus.OK, data });
    } catch (error: unknown) {
      return sendCaughtError(res, error);
    }
  }

  @Get('products/:id/stock-movements')
  @Roles({ roles: ['ADMIN'] })
  @swagger.ApiOperation({ summary: 'Bought / sold / remaining quantities' })
  async stockMovements(@Res() res: Response, @Param('id') id: string) {
    try {
      const data = await this.catalogService.getStockMovements(id);
      return res.status(HttpStatus.OK).json({ statusCode: HttpStatus.OK, data });
    } catch (error: unknown) {
      return sendCaughtError(res, error);
    }
  }

  @Get('products/:id/stock-entries')
  @Roles({ roles: ['ADMIN'] })
  @swagger.ApiOperation({ summary: 'List purchases of a product' })
  async listStockEntries(@Res() res: Response, @Param('id') id: string) {
    try {
      const data = await this.catalogService.listStockEntries(id);
      return res.status(HttpStatus.OK).json({ statusCode: HttpStatus.OK, data });
    } catch (error: unknown) {
      return sendCaughtError(res, error);
    }
  }

  @Post('products/:id/stock')
  @Roles({ roles: ['ADMIN'] })
  @swagger.ApiOperation({ summary: 'Manually set the stock quantity of a product' })
  async setProductStock(
    @Res() res: Response,
    @Req() req: IRequest,
    @Param('id') id: string,
    @Body() body: AdjustPosStockDto,
  ) {
    try {
      const dto = await validateBody(AdjustPosStockDto, body, res);
      if (!dto) return;
      const data = await this.catalogService.setStock(id, dto, req.user?.id);
      return res.status(HttpStatus.OK).json({ statusCode: HttpStatus.OK, data });
    } catch (error: unknown) {
      return sendCaughtError(res, error);
    }
  }

  @Post('products/:id/stock-entries')
  @Roles({ roles: ['ADMIN'] })
  @swagger.ApiOperation({ summary: 'Record a purchase (adds stock)' })
  async createStockEntry(
    @Res() res: Response,
    @Req() req: IRequest,
    @Param('id') id: string,
    @Body() body: CreatePosStockEntryDto,
  ) {
    try {
      const dto = await validateBody(CreatePosStockEntryDto, body, res);
      if (!dto) return;
      const data = await this.catalogService.createStockEntry(id, dto, req.user?.id);
      return res.status(HttpStatus.CREATED).json({ statusCode: HttpStatus.CREATED, data });
    } catch (error: unknown) {
      return sendCaughtError(res, error);
    }
  }

  @Delete('products/:id/stock-entries/:entryId')
  @Roles({ roles: ['ADMIN'] })
  @swagger.ApiOperation({ summary: 'Cancel a purchase (removes its quantity from stock)' })
  async deleteStockEntry(
    @Res() res: Response,
    @Req() req: IRequest,
    @Param('id') id: string,
    @Param('entryId') entryId: string,
  ) {
    try {
      const data = await this.catalogService.deleteStockEntry(id, entryId, req.user?.id);
      return res.status(HttpStatus.OK).json({ statusCode: HttpStatus.OK, data });
    } catch (error: unknown) {
      return sendCaughtError(res, error);
    }
  }

  @Get('products/deleted')
  @Roles({ roles: ['ADMIN'] })
  @swagger.ApiOperation({ summary: 'List soft-deleted POS products' })
  @ApiPaginationQuery({ defaultPage: 1, defaultPerPage: 10, maxPerPage: 100 })
  @ApiSortingQuery(PRODUCT_SORTING_OPTIONS)
  async listDeletedProducts(
    @Res() res: Response,
    @PaginationQuery({ defaultPage: 1, defaultPerPage: 10, maxPerPage: 100 })
    pagination: PaginationData,
    @SortingQuery(PRODUCT_SORTING_OPTIONS) orderBy: Record<string, unknown>[],
  ) {
    try {
      const data = await this.catalogService.listDeletedProducts(pagination, orderBy);
      return res.status(HttpStatus.OK).json({ statusCode: HttpStatus.OK, data });
    } catch (error: unknown) {
      return sendCaughtError(res, error);
    }
  }

  @Get('products/:id')
  @Roles({ roles: ['ADMIN'] })
  @swagger.ApiOperation({ summary: 'POS product detail' })
  async getProduct(@Res() res: Response, @Param('id') id: string) {
    try {
      const data = await this.catalogService.getProductById(id);
      return res.status(HttpStatus.OK).json({ statusCode: HttpStatus.OK, data });
    } catch (error: unknown) {
      return sendCaughtError(res, error);
    }
  }

  @Post('products/:id/restore')
  @Roles({ roles: ['ADMIN'] })
  @swagger.ApiOperation({ summary: 'Restore a soft-deleted POS product' })
  async restoreProduct(@Res() res: Response, @Req() req: IRequest, @Param('id') id: string) {
    try {
      const data = await this.catalogService.restoreProduct(id, req.user?.id);
      return res.status(HttpStatus.OK).json({ statusCode: HttpStatus.OK, data });
    } catch (error: unknown) {
      return sendCaughtError(res, error);
    }
  }

  @Delete('products/:id/hard')
  @Roles({ roles: ['ADMIN'] })
  @swagger.ApiOperation({ summary: 'Permanently delete a soft-deleted POS product' })
  async hardDeleteProduct(@Res() res: Response, @Req() req: IRequest, @Param('id') id: string) {
    try {
      const data = await this.catalogService.hardDeleteProduct(id, req.user?.id);
      return res.status(HttpStatus.OK).json({ statusCode: HttpStatus.OK, data });
    } catch (error: unknown) {
      return sendCaughtError(res, error);
    }
  }

  @Post('products/:id')
  @Roles({ roles: ['ADMIN'] })
  @swagger.ApiOperation({ summary: 'Update a POS product' })
  async updateProduct(
    @Res() res: Response,
    @Req() req: IRequest,
    @Param('id') id: string,
    @Body() body: UpdatePosProductDto,
  ) {
    try {
      const dto = await validateBody(UpdatePosProductDto, body, res);
      if (!dto) return;
      const data = await this.catalogService.updateProduct(id, dto, req.user?.id);
      return res.status(HttpStatus.OK).json({ statusCode: HttpStatus.OK, data });
    } catch (error: unknown) {
      return sendCaughtError(res, error);
    }
  }

  @Delete('products/:id')
  @Roles({ roles: ['ADMIN'] })
  @swagger.ApiOperation({ summary: 'Delete a POS product' })
  async deleteProduct(@Res() res: Response, @Req() req: IRequest, @Param('id') id: string) {
    try {
      const data = await this.catalogService.deleteProduct(id, req.user?.id);
      return res.status(HttpStatus.OK).json({ statusCode: HttpStatus.OK, data });
    } catch (error: unknown) {
      return sendCaughtError(res, error);
    }
  }
}

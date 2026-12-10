import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import { ShoppingService } from './shopping.service.js';
import { CreateShoppingListDto } from './dto/create-shopping-list.dto.js';
import { CreateShoppingItemDto, ReviewShoppingItemDto, UpdateShoppingItemDto } from './dto/create-shopping-item.dto.js';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard.js';
import { WorkspaceGuard } from '../../common/guards/workspace.guard.js';
import { PermissionsGuard } from '../../common/guards/permissions.guard.js';
import { RequirePermissions } from '../../common/decorators/require-permissions.decorator.js';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';

@ApiTags('Living - Shopping Lists')
@ApiBearerAuth()
@ApiCookieAuth()
@UseGuards(JwtAuthGuard, WorkspaceGuard)
@Controller('households/:workspaceId/shopping-lists')
export class ShoppingController {
  constructor(private readonly shoppingService: ShoppingService) {}

  @Post()
  @UseGuards(PermissionsGuard)
  @RequirePermissions('shopping:manage')
  @ApiOperation({ summary: 'Create a shared shopping list' })
  @ApiParam({ name: 'workspaceId', description: 'Household Workspace ID' })
  @ApiCreatedResponse({ description: 'Shopping list created successfully' })
  async createList(
    @Param('workspaceId') workspaceId: string,
    @CurrentUser('id') userId: string,
    @Body() dto: CreateShoppingListDto,
  ) {
    const list = await this.shoppingService.createList(
      workspaceId,
      userId,
      dto,
    );
    return { list };
  }

  @Get()
  @UseGuards(PermissionsGuard)
  @RequirePermissions('expenses:view')
  @ApiOperation({ summary: 'List all household shopping lists and items' })
  @ApiParam({ name: 'workspaceId', description: 'Household Workspace ID' })
  @ApiOkResponse({ description: 'Shopping lists retrieved' })
  async findAll(@Param('workspaceId') workspaceId: string) {
    const lists = await this.shoppingService.findAllLists(workspaceId);
    return { lists };
  }

  @Get(':id')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('expenses:view')
  @ApiOperation({ summary: 'Get single shopping list with items' })
  @ApiParam({ name: 'workspaceId', description: 'Household Workspace ID' })
  @ApiParam({ name: 'id', description: 'Shopping List ID' })
  @ApiOkResponse({ description: 'Shopping list retrieved' })
  async findOne(
    @Param('workspaceId') workspaceId: string,
    @Param('id') id: string,
  ) {
    const list = await this.shoppingService.findOneList(workspaceId, id);
    return { list };
  }

  @Delete(':id')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('shopping:manage')
  @ApiOperation({ summary: 'Delete shopping list' })
  @ApiParam({ name: 'workspaceId', description: 'Household Workspace ID' })
  @ApiParam({ name: 'id', description: 'Shopping List ID' })
  @ApiOkResponse({ description: 'Shopping list deleted' })
  async deleteList(
    @Param('workspaceId') workspaceId: string,
    @Param('id') id: string,
    @CurrentUser('id') userId: string,
  ) {
    return this.shoppingService.deleteList(workspaceId, id, userId);
  }

  @Patch(':id')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('shopping:manage')
  @ApiOperation({ summary: 'Update or rename shopping list' })
  @ApiParam({ name: 'workspaceId', description: 'Household Workspace ID' })
  @ApiParam({ name: 'id', description: 'Shopping List ID' })
  @ApiOkResponse({ description: 'Shopping list updated' })
  async updateList(
    @Param('workspaceId') workspaceId: string,
    @Param('id') id: string,
    @CurrentUser('id') userId: string,
    @Body() dto: CreateShoppingListDto,
  ) {
    const list = await this.shoppingService.updateList(
      workspaceId,
      id,
      userId,
      dto,
    );
    return { list };
  }

  @Post(':listId/items')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('shopping:manage')
  @ApiOperation({ summary: 'Add item to shopping list' })
  @ApiParam({ name: 'workspaceId', description: 'Household Workspace ID' })
  @ApiParam({ name: 'listId', description: 'Shopping List ID' })
  @ApiCreatedResponse({ description: 'Item added successfully' })
  async addItem(
    @Param('workspaceId') workspaceId: string,
    @Param('listId') listId: string,
    @CurrentUser('id') userId: string,
    @Body() dto: CreateShoppingItemDto,
  ) {
    const item = await this.shoppingService.addItem(
      workspaceId,
      listId,
      userId,
      dto,
    );
    return { item };
  }

  @Patch(':listId/items/:itemId')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('shopping:manage')
  @ApiOperation({ summary: 'Update item (quantity, name, or mark purchased)' })
  @ApiParam({ name: 'workspaceId', description: 'Household Workspace ID' })
  @ApiParam({ name: 'listId', description: 'Shopping List ID' })
  @ApiParam({ name: 'itemId', description: 'Shopping Item ID' })
  @ApiOkResponse({ description: 'Item updated' })
  async updateItem(
    @Param('workspaceId') workspaceId: string,
    @Param('listId') listId: string,
    @Param('itemId') itemId: string,
    @CurrentUser('id') userId: string,
    @Body() dto: UpdateShoppingItemDto,
  ) {
    const item = await this.shoppingService.updateItem(
      workspaceId,
      listId,
      itemId,
      userId,
      dto,
    );
    return { item };
  }

  @Patch(':listId/items/:itemId/review')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('shopping:manage')
  async reviewItem(
    @Param('workspaceId') workspaceId: string,
    @Param('listId') listId: string,
    @Param('itemId') itemId: string,
    @CurrentUser('id') userId: string,
    @Body() body: ReviewShoppingItemDto,
  ) {
    return { item: await this.shoppingService.reviewItem(workspaceId, listId, itemId, userId, body.approve) };
  }

  @Delete(':listId/items/:itemId')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('shopping:manage')
  @ApiOperation({ summary: 'Delete item from shopping list' })
  @ApiParam({ name: 'workspaceId', description: 'Household Workspace ID' })
  @ApiParam({ name: 'listId', description: 'Shopping List ID' })
  @ApiParam({ name: 'itemId', description: 'Shopping Item ID' })
  @ApiOkResponse({ description: 'Item deleted' })
  async deleteItem(
    @Param('workspaceId') workspaceId: string,
    @Param('listId') listId: string,
    @Param('itemId') itemId: string,
    @CurrentUser('id') userId: string,
  ) {
    return this.shoppingService.deleteItem(
      workspaceId,
      listId,
      itemId,
      userId,
    );
  }
}

